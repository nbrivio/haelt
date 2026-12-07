"use client";
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { BASEMAP_STYLE, distanceMeters, isSelectable, spanMeters, MAX_QUERY_SPAN_M, type Bounds, type GwrBuilding } from "@a-real/data";
import type { GeoPoint } from "@a-real/domain";
import { centroid, inFootprint, type Footprint } from "@/lib/geo";
import type { PickedBuilding } from "./state";

export interface MapTap {
  kind: "gwr";
  building: GwrBuilding;
  footprint: Footprint | null;
  height: number | null;
}
export interface MapTapUnregistered { kind: "unregistered"; point: GeoPoint; footprint: Footprint; height: number | null }

interface Props {
  center: GeoPoint;
  buildings: GwrBuilding[];
  picked: PickedBuilding[];
  threeD: boolean;
  onTap(t: MapTap | MapTapUnregistered): void;
  onFootprint(key: string, footprint: Footprint, height: number | null): void;
  /** Ausschnitt nach Verschieben; null = zu weit herausgezoomt für eine Abfrage. */
  onViewChange(b: Bounds | null, center: GeoPoint): void;
}

const GROUND = "#0A2724", GROWTH = "#CFF25A", SKY = "#C8D8E6";
const CH_BOUNDS: [number, number, number, number] = [5.8, 45.7, 10.6, 47.9];
const BUILDING_LAYER = "building";

const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });
const asFootprint = (f: MapGeoJSONFeature): Footprint | null =>
  f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon" ? (f.geometry as Footprint) : null;
const heightOf = (f: MapGeoJSONFeature) => (typeof f.properties?.render_height === "number" ? f.properties.render_height : null);

/**
 * Karte mit amtlichen Gebäuden. Hintergrund: swisstopo Light Base Map (Vektor).
 * Gebäudepunkte: GWR. Grundrisse nur als Darstellungshilfe aus der Grundkarte, nicht gespeichert.
 */
export default function BuildingMap({ center, buildings, picked, threeD, onTap, onFootprint, onViewChange }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const markers = useRef(new Map<string, maplibregl.Marker>());
  // Neueste Props für Ereignis-Handler, ohne die Karte neu aufzubauen.
  const latest = useRef({ buildings, picked, onTap, onFootprint, onViewChange });
  useEffect(() => { latest.current = { buildings, picked, onTap, onFootprint, onViewChange }; });

  useEffect(() => {
    if (!el.current) return;
    let m: maplibregl.Map;
    try {
      m = new maplibregl.Map({
        container: el.current, style: BASEMAP_STYLE, center: [center.lon, center.lat], zoom: 17.3, minZoom: 12, maxZoom: 20,
        maxBounds: CH_BOUNDS, attributionControl: { compact: true, customAttribution: "Gebäude: BFS (GWR)" },
        dragRotate: true, pitchWithRotate: true,
      });
    } catch {
      // Kein WebGL o. Ä.: die Liste bleibt als vollwertige Alternative.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed("Die Karte kann auf diesem Gerät nicht angezeigt werden. Wähle die Gebäude in der Liste.");
      return;
    }
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    m.on("error", (e) => { if (!m.loaded() && /style|Failed to fetch/i.test(String(e.error?.message))) setFailed("Die Hintergrundkarte ist nicht erreichbar. Wähle die Gebäude in der Liste."); });
    m.on("load", () => {
      m.addSource("ar-gwr", { type: "geojson", data: fc([]) });
      m.addSource("ar-sel", { type: "geojson", data: fc([]) });
      m.addLayer({ id: "ar-sel-fill", type: "fill", source: "ar-sel", paint: { "fill-color": GROWTH, "fill-opacity": 0.7 } });
      m.addLayer({ id: "ar-sel-line", type: "line", source: "ar-sel", paint: { "line-color": GROUND, "line-width": 2 } });
      m.addLayer({
        id: "ar-gwr", type: "circle", source: "ar-gwr",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 3, 17, 6, 19, 9],
          "circle-color": ["case", ["get", "sel"], GROWTH, "#FFFFFF"],
          "circle-stroke-color": GROUND,
          "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 14, 1, 18, 2],
        },
      });
      setLoaded(true);
    });
    const tapRadius = 10;
    m.on("click", (e) => {
      const { buildings: all, onTap: tap } = latest.current;
      const box: [maplibregl.PointLike, maplibregl.PointLike] = [[e.point.x - tapRadius, e.point.y - tapRadius], [e.point.x + tapRadius, e.point.y + tapRadius]];
      const footprintF = m.getLayer(BUILDING_LAYER) ? m.queryRenderedFeatures(e.point, { layers: [BUILDING_LAYER] })[0] : undefined;
      const footprint = footprintF ? asFootprint(footprintF) : null;
      const height = footprintF ? heightOf(footprintF) : null;
      const at = { lat: e.lngLat.lat, lon: e.lngLat.lng };
      // 1) Gebäudepunkt direkt getroffen
      const dot = m.queryRenderedFeatures(box, { layers: ["ar-gwr"] })[0];
      const byDot = dot && all.find((b) => b.egid === dot.properties?.egid);
      if (byDot) { tap({ kind: "gwr", building: byDot, footprint: footprint && inFootprint(byDot.point, footprint) ? footprint : null, height }); return; }
      // 2) Grundriss getroffen: Registereintrag darin suchen, sonst als Gebäude ohne EGID anbieten
      if (footprint) {
        const inside = all.filter((b) => isSelectable(b) && inFootprint(b.point, footprint));
        const best = inside.sort((a, b) => distanceMeters(a.point, at) - distanceMeters(b.point, at))[0];
        if (best) tap({ kind: "gwr", building: best, footprint, height });
        else tap({ kind: "unregistered", point: centroid(footprint), footprint, height });
      }
    });
    m.on("mousemove", (e) => {
      const hit = m.queryRenderedFeatures(e.point, { layers: ["ar-gwr", ...(m.getLayer(BUILDING_LAYER) ? [BUILDING_LAYER] : [])] }).length > 0;
      m.getCanvas().style.cursor = hit ? "pointer" : "";
    });
    m.on("moveend", () => {
      const b = m.getBounds();
      const c = m.getCenter();
      const bounds = { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() };
      latest.current.onViewChange(spanMeters(bounds) <= MAX_QUERY_SPAN_M ? bounds : null, { lat: c.lat, lon: c.lng });
    });
    // Container wird bei «Liste» ausgeblendet: beim Wiedereinblenden neu vermessen.
    const ro = new ResizeObserver(() => { if (el.current?.offsetWidth) m.resize(); });
    ro.observe(el.current);
    const ms = markers.current;
    return () => { ro.disconnect(); ms.forEach((mk) => mk.remove()); ms.clear(); m.remove(); map.current = null; };
    // Karte nur einmal aufbauen; Zentrum wird unten nachgeführt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Neue Adresse: dorthin fliegen
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const c = m.getCenter();
    if (distanceMeters({ lat: c.lat, lon: c.lng }, center) > 30) m.flyTo({ center: [center.lon, center.lat], zoom: 17.3, essential: false });
  }, [center]);

  // Daten in die Quellen schreiben
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded) return;
    const sel = new Set(picked.map((p) => p.egid).filter(Boolean));
    (m.getSource("ar-gwr") as GeoJSONSource).setData(fc(buildings.filter(isSelectable).map((b) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [b.point.lon, b.point.lat] }, properties: { egid: b.egid, sel: sel.has(b.egid) },
    }))));
    (m.getSource("ar-sel") as GeoJSONSource).setData(fc(picked.filter((p) => p.footprint).map((p) => ({
      type: "Feature", geometry: p.footprint!, properties: { key: p.key, h: p.height ?? 8 },
    }))));
    // Fehlende Grundrisse nachziehen (z. B. Auswahl über die Liste)
    for (const p of picked) {
      if (p.footprint || !p.point || !m.getLayer(BUILDING_LAYER)) continue;
      const px = m.project([p.point.lon, p.point.lat]);
      const f = m.queryRenderedFeatures(px, { layers: [BUILDING_LAYER] })[0];
      const fp = f && asFootprint(f);
      if (fp && inFootprint(p.point, fp)) latest.current.onFootprint(p.key, fp, heightOf(f));
    }
    // Code-Marken der gewählten Gebäude
    const want = new Map(picked.filter((p) => p.point).map((p) => [p.key, p]));
    for (const [k, mk] of markers.current) if (!want.has(k)) { mk.remove(); markers.current.delete(k); }
    for (const [k, p] of want) {
      let mk = markers.current.get(k);
      if (!mk) {
        const div = document.createElement("div");
        div.className = "ar-code-marker";
        mk = new maplibregl.Marker({ element: div, anchor: "bottom", offset: [0, -10] }).setLngLat([p.point!.lon, p.point!.lat]).addTo(m);
        markers.current.set(k, mk);
      }
      mk.getElement().textContent = p.code || "?";
      mk.getElement().title = p.name || p.code;
    }
  }, [buildings, picked, loaded]);

  // 3D-Vorschau: Höhen aus der Grundkarte, gewählte Gebäude in Growth
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded) return;
    const baseSource = Object.keys(m.getStyle().sources).find((s) => s.startsWith("base"));
    if (threeD) {
      if (baseSource && !m.getLayer("ar-3d-all")) {
        m.addLayer({
          id: "ar-3d-all", type: "fill-extrusion", source: baseSource, "source-layer": "building", minzoom: 14,
          paint: { "fill-extrusion-color": SKY, "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": 0.9 },
        }, "ar-sel-fill");
      }
      if (!m.getLayer("ar-3d-sel")) {
        m.addLayer({ id: "ar-3d-sel", type: "fill-extrusion", source: "ar-sel", paint: { "fill-extrusion-color": GROWTH, "fill-extrusion-height": ["+", ["get", "h"], 0.3], "fill-extrusion-opacity": 0.95 } }, "ar-gwr");
      }
      m.setLayoutProperty("ar-sel-fill", "visibility", "none");
      m.easeTo({ pitch: 55, bearing: -18, duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 600 });
    } else {
      for (const id of ["ar-3d-sel", "ar-3d-all"]) if (m.getLayer(id)) m.removeLayer(id);
      m.setLayoutProperty("ar-sel-fill", "visibility", "visible");
      m.easeTo({ pitch: 0, bearing: 0, duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400 });
    }
  }, [threeD, loaded]);

  if (failed) {
    return <div role="status" className="flex h-full items-center justify-center bg-stage-text dark:bg-surface-2 p-6 text-center text-[14.5px] text-muted">{failed}</div>;
  }
  return <div ref={el} className="h-full w-full" role="application" aria-label="Karte: Gebäude antippen, um sie zu wählen. Die Liste daneben bietet dieselbe Auswahl." />;
}
