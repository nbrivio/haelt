"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { BASEMAP_STYLE } from "@a-real/data";
import type { GeoPoint } from "@a-real/domain";
import type { ArealElement } from "@/lib/areal";
import { inFootprint, type Footprint } from "@/lib/geo";
import { Pin } from "./pin";
import { StageControls } from "./controls";

const GROUND = "#0A2724", GROWTH = "#D7FF2E", SKY = "#C8D8E6";
const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });
type Prints = Map<string, { f: Footprint; h: number }>;
function drawAreal(m: maplibregl.Map | null, prints: Prints, selectedId: string | null) {
  if (!m?.getSource("ar-areal")) return;
  (m.getSource("ar-areal") as GeoJSONSource).setData(fc([...prints].map(([id, { f, h }]) => ({ type: "Feature", geometry: f, properties: { id, h, sel: id === selectedId } }))));
}

/**
 * Echtes Areal in 3D: swisstopo-Grundkarte, Gebäudehöhen aus der Vektorkarte, eigene Gebäude
 * über ihre amtliche Koordinate (EGID) hervorgehoben. Darstellung, keine Vermessung.
 */
export default function RealStage({ elements, center, selectedId, onSelect, padTop = 96, padBottom = 120, padLeft = 0, padRight = 0 }: {
  elements: ArealElement[]; center: GeoPoint; selectedId: string | null; onSelect(id: string | null): void;
  padTop?: number; padBottom?: number; padLeft?: number; padRight?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hosts, setHosts] = useState<{ id: string; node: HTMLElement }[]>([]);
  const footprints = useRef<Prints>(new Map());
  const latest = useRef({ onSelect, elements, selectedId });
  useEffect(() => { latest.current = { onSelect, elements, selectedId }; });

  const placed = elements.filter((e) => e.location.point);

  useEffect(() => {
    if (!el.current) return;
    let m: maplibregl.Map;
    try {
      m = new maplibregl.Map({
        container: el.current, style: BASEMAP_STYLE, center: [center.lon, center.lat], zoom: 17, pitch: 58, bearing: -24,
        minZoom: 14, maxZoom: 20, attributionControl: { compact: true, customAttribution: "Gebäude: BFS (GWR)" },
      });
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
      return;
    }
    map.current = m;
    m.on("load", () => {
      const base = Object.keys(m.getStyle().sources).find((s) => s.startsWith("base"));
      if (base) {
        m.addLayer({
          id: "ar-3d-context", type: "fill-extrusion", source: base, "source-layer": "building", minzoom: 14,
          paint: { "fill-extrusion-color": SKY, "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": 0.85 },
        });
      }
      m.addSource("ar-areal", { type: "geojson", data: fc([]) });
      m.addLayer({
        id: "ar-3d-areal", type: "fill-extrusion", source: "ar-areal",
        paint: { "fill-extrusion-color": ["case", ["get", "sel"], GROWTH, "#FFFFFF"], "fill-extrusion-height": ["+", ["get", "h"], 0.4], "fill-extrusion-opacity": 0.97 },
      });
      m.addLayer({ id: "ar-areal-line", type: "line", source: "ar-areal", paint: { "line-color": GROUND, "line-width": 1.5 } });
      setLoaded(true);
    });
    m.on("click", "ar-3d-areal", (e) => { const id = e.features?.[0]?.properties?.id; if (typeof id === "string") latest.current.onSelect(id); });
    m.on("click", (e) => { if (!m.queryRenderedFeatures(e.point, { layers: m.getLayer("ar-3d-areal") ? ["ar-3d-areal"] : [] }).length) latest.current.onSelect(null); });
    m.on("error", () => { if (!m.loaded()) setFailed(true); });
    const ro = new ResizeObserver(() => m.resize());
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marker anlegen und Ausschnitt einpassen
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded) return;
    const ms = placed.map((e) => {
      const node = document.createElement("div");
      const mk = new maplibregl.Marker({ element: node, anchor: "bottom" }).setLngLat([e.location.point!.lon, e.location.point!.lat]).addTo(m);
      return { id: e.id, node, mk };
    });
     
    setHosts(ms.map(({ id, node }) => ({ id, node })));
    if (placed.length > 1) {
      const lons = placed.map((e) => e.location.point!.lon), lats = placed.map((e) => e.location.point!.lat);
      m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: { top: padTop + 60, bottom: padBottom + 20, left: padLeft + 40, right: padRight + 40 }, maxZoom: 18.2, duration: 0, pitch: 58, bearing: -24 });
    }
    // Grundrisse der eigenen Gebäude aus der Grundkarte holen, sobald sie gezeichnet ist
    const pick = () => {
      if (!m.getLayer("building")) return;
      for (const e of placed) {
        if (footprints.current.has(e.id)) continue;
        const px = m.project([e.location.point!.lon, e.location.point!.lat]);
        const f = m.queryRenderedFeatures(px, { layers: ["building"] })[0] as MapGeoJSONFeature | undefined;
        if (f && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon") && inFootprint(e.location.point!, f.geometry as Footprint)) {
          footprints.current.set(e.id, { f: f.geometry as Footprint, h: typeof f.properties?.render_height === "number" ? f.properties.render_height : 8 });
        }
      }
      drawAreal(m, footprints.current, latest.current.selectedId);
    };
    m.once("idle", pick);
    return () => { ms.forEach((x) => x.mk.remove()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, elements.map((e) => e.id).join()]);

  useEffect(() => { if (loaded) drawAreal(map.current, footprints.current, selectedId); }, [selectedId, loaded]);

  if (failed) return <div className="absolute inset-0 grid place-items-center bg-sky p-6 text-center text-[15px] text-ground">Die 3D-Karte ist gerade nicht erreichbar. Alle Angaben stehen in den Panels.</div>;
  return (
    <div className="absolute inset-0">
      <div ref={el} className="absolute inset-0" role="application" aria-label="3D-Karte des Areals. Die Gebäude-Markierungen sind Knöpfe." />
      {hosts.map(({ id, node }) => {
        const e = elements.find((x) => x.id === id);
        return e ? createPortal(<Pin free el={e} selected={selectedId === id} onSelect={() => onSelect(id)} stem={22} />, node, id) : null;
      })}
      <StageControls className="absolute" style={{ bottom: Math.max(16, padBottom - 64), right: padRight > 24 ? padRight + 8 : 16 }}
        onRotate={(d) => map.current?.easeTo({ bearing: (map.current.getBearing() ?? 0) + d, duration: 320 })}
        onZoom={(f) => map.current?.easeTo({ zoom: (map.current.getZoom() ?? 17) + (f > 1 ? 0.6 : -0.6), duration: 200 })}
        onReset={() => map.current?.easeTo({ center: [center.lon, center.lat], zoom: 17, pitch: 58, bearing: -24, duration: 400 })} />
    </div>
  );
}
