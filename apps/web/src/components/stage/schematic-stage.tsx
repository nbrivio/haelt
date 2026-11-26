"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SchematicShape } from "@a-real/data";
import type { ArealElement } from "@/lib/areal";
import { toneOf } from "@/lib/areal";
import { centroid, depth, project, toPath, visibleSides, type P2, type View } from "@/lib/iso";
import { Pin } from "./pin";
import { StageControls } from "./controls";

const C = {
  plate: "#C8D8E6", plateSide: "#A9BCCD", grid: "#E3ECF4", line: "#0A2724",
  top: "#FFFFFF", sideLight: "#F3F1E8", sideDark: "#DAD7CB",
  selTop: "#D7FF2E", selLight: "#C5EB22", selDark: "#A6C81A", zone: "#EEF8CB",
};
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Schematisches Areal als isometrisches Modell aus den Grundformen der Marke.
 * Ziehen dreht, Rad oder Knöpfe zoomen. Keine echten Grundrisse.
 */
export default function SchematicStage({ elements, shapes, bounds, selectedId, onSelect, padTop = 96, padBottom = 120, padLeft = 0, padRight = 0 }: {
  elements: ArealElement[]; shapes: Record<string, SchematicShape>; bounds: { w: number; d: number };
  selectedId: string | null; onSelect(id: string | null): void;
  padTop?: number; padBottom?: number; padLeft?: number; padRight?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [angle, setAngle] = useState(-28);
  const [zoom, setZoom] = useState(1);
  const [rise, setRise] = useState(reduced() ? 1 : 0);
  const [grabbing, setGrabbing] = useState(false);
  const drag = useRef<{ x: number; a: number; moved: boolean } | null>(null);
  const anim = useRef<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Gebäude wachsen beim Öffnen aus dem Grundriss: «Flächen erschliessen sich».
  useEffect(() => {
    if (rise === 1) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 900); setRise(ease(k)); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const turnTo = (target: number) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    if (reduced()) { setAngle(target); return; }
    const from = angle, t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 320); setAngle(from + (target - from) * ease(k)); if (k < 1) anim.current = requestAnimationFrame(step); };
    anim.current = requestAnimationFrame(step);
  };

  const view: View = { angle, cx: bounds.w / 2, cy: bounds.d / 2 };
  const plate: P2[] = [[-6, -6], [bounds.w + 6, -6], [bounds.w + 6, bounds.d + 6], [-6, bounds.d + 6]];

  // Einpassen: projizierte Ecken der Platte plus höchstes Gebäude
  const fit = useMemo(() => {
    const maxH = Math.max(14, ...Object.values(shapes).map((s) => s.h));
    const pts = plate.flatMap((p) => [project(p, -1.5, view), project(p, maxH, view)]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const aw = Math.max(1, size.w - padLeft - padRight - 32), ah = Math.max(1, size.h - padTop - padBottom);
    const s = Math.min(aw / (maxX - minX), ah / (maxY - minY)) * zoom;
    const ox = padLeft + 16 + (aw - (maxX - minX) * s) / 2 - minX * s;
    const oy = padTop + (ah - (maxY - minY) * s) / 2 - minY * s;
    return { s, ox, oy };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, angle, zoom, shapes, bounds, padTop, padBottom, padLeft, padRight]);
  const tx = ([x, y]: P2): P2 => [x * fit.s + fit.ox, y * fit.s + fit.oy];
  const path = (pts: P2[]) => toPath(pts.map(tx));

  const byId = new Map(elements.map((e) => [e.id, e]));
  const placed = elements.filter((e) => shapes[e.id]);
  const order = [...placed].sort((a, b) => depth(centroid(shapes[a.id]!.poly), view) - depth(centroid(shapes[b.id]!.poly), view));
  const zones = order.filter((e) => shapes[e.id]!.h === 0);
  const buildings = order.filter((e) => shapes[e.id]!.h > 0);
  const dim = (id: string) => selectedId !== null && selectedId !== id;

  // Gitter alle 6 m auf der Platte
  const grid: string[] = [];
  for (let x = 0; x <= bounds.w; x += 6) grid.push(path([project([x, -6], 0, view), project([x, bounds.d + 6], 0, view)]).replace("Z", ""));
  for (let y = 0; y <= bounds.d; y += 6) grid.push(path([project([-6, y], 0, view), project([bounds.w + 6, y], 0, view)]).replace("Z", ""));

  const sw = Math.max(1, fit.s * 0.11); // Linienstärke skaliert mit, wie im Grafiksystem

  return (
    <div ref={box} className="absolute inset-0 touch-none select-none overflow-hidden"
      onPointerDown={(e) => { drag.current = { x: e.clientX, a: angle, moved: false }; (e.target as Element).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 4) d.moved = true; if (d.moved) { setGrabbing(true); setAngle(d.a + dx * 0.35); } }}
      onPointerUp={() => { setGrabbing(false); setTimeout(() => { drag.current = null; }, 0); }}
      onWheel={(e) => setZoom((z) => Math.min(2.4, Math.max(0.6, z * (e.deltaY > 0 ? 0.92 : 1.08))))}
      onClick={() => { if (!drag.current?.moved) onSelect(null); }}
      style={{ cursor: grabbing ? "grabbing" : "grab" }}>
      {size.w > 0 && (
        <svg width={size.w} height={size.h} className="absolute inset-0" role="img" aria-label="Schematisches Modell des Areals">
          {/* Platte mit Kante */}
          {visibleSides(plate, 1.5, view).map((s, i) => (
            <path key={`ps${i}`} d={path(s.pts.map(([x, y], k) => (k < 2 ? [x, y + 1.5] : [x, y]) as P2))} fill={C.plateSide} stroke={C.line} strokeWidth={sw * 0.7} strokeLinejoin="round" />
          ))}
          <path d={path(plate.map((p) => project(p, 0, view)))} fill={C.plate} stroke={C.line} strokeWidth={sw * 0.7} strokeLinejoin="round" />
          <g stroke={C.grid} strokeWidth={Math.max(0.5, sw * 0.35)} fill="none">{grid.map((d, i) => <path key={i} d={d} />)}</g>

          {/* Aussenzonen: flach, mit Spielfeldlinien */}
          {zones.map((e) => {
            const sh = shapes[e.id]!;
            const xs = sh.poly.map((p) => p[0]), ys = sh.poly.map((p) => p[1]);
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
            const mx = (x0 + x1) / 2, inset = 3;
            const court: P2[][] = sh.court ? [
              [[x0 + inset, y0 + inset], [x1 - inset, y0 + inset], [x1 - inset, y1 - inset], [x0 + inset, y1 - inset]],
              [[mx, y0 + inset], [mx, y1 - inset]],
              Array.from({ length: 25 }, (_, i) => [mx + 3.5 * Math.cos((i / 24) * Math.PI * 2), (y0 + y1) / 2 + 3.5 * Math.sin((i / 24) * Math.PI * 2)] as P2),
            ] : [];
            return (
              <g key={e.id} opacity={dim(e.id) ? 0.55 : 1} onClick={(ev) => { ev.stopPropagation(); if (!drag.current?.moved) onSelect(e.id); }} className="cursor-pointer">
                <path d={path(sh.poly.map((p) => project(p, 0.05, view)))} fill={selectedId === e.id ? C.selTop : C.zone} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
                {court.map((ln, i) => <path key={i} d={path(ln.map((p) => project(p, 0.06, view))).replace(i === 1 ? "Z" : "", "")} fill="none" stroke={C.line} strokeWidth={sw * 0.6} />)}
              </g>
            );
          })}

          {/* Gebäude, von hinten nach vorne */}
          {buildings.map((e) => {
            const sh = shapes[e.id]!;
            const h = sh.h * rise;
            const sel = selectedId === e.id;
            const tone = toneOf(byId.get(e.id)!.status);
            return (
              <g key={e.id} opacity={dim(e.id) ? 0.55 : 1} onClick={(ev) => { ev.stopPropagation(); if (!drag.current?.moved) onSelect(e.id); }} className="cursor-pointer">
                {(() => {
                  const sides = visibleSides(sh.poly, h, view);
                  const fillOf = (sd: (typeof sides)[number]) => (sd.shade > 0.5 ? (sel ? C.selDark : C.sideDark) : (sel ? C.selLight : C.sideLight));
                  // Flächen ohne Kontur, danach nur echte Kanten: Bögen bleiben ruhig, Ecken bleiben scharf.
                  const edges = sides.flatMap((sd) => [
                    `M${tx(sd.pts[0]!).join(",")}L${tx(sd.pts[1]!).join(",")}`,
                    ...(sd.cornerA ? [`M${tx(sd.pts[0]!).join(",")}L${tx(sd.pts[3]!).join(",")}`] : []),
                    ...(sd.cornerB ? [`M${tx(sd.pts[1]!).join(",")}L${tx(sd.pts[2]!).join(",")}`] : []),
                  ]);
                  return (
                    <>
                      {sides.map((sd, i) => <path key={i} d={path(sd.pts)} fill={fillOf(sd)} stroke={fillOf(sd)} strokeWidth={0.6} strokeLinejoin="round" />)}
                      <path d={edges.join("")} fill="none" stroke={C.line} strokeWidth={sw} strokeLinecap="round" />
                    </>
                  );
                })()}
                <path d={path(sh.poly.map((p) => project(p, h, view)))} fill={sel ? C.selTop : C.top} stroke={tone === "danger" && !sel ? "#A22D32" : C.line} strokeWidth={tone === "danger" && !sel ? sw * 2 : sw} strokeLinejoin="round" />
              </g>
            );
          })}
        </svg>
      )}

      {/* Markierungen als echte Buttons über dem Modell */}
      {size.w > 0 && placed.map((e) => {
        const sh = shapes[e.id]!;
        const [x, y] = tx(project(centroid(sh.poly), sh.h * rise, view));
        return (
          <div key={e.id} className="absolute" style={{ left: x, top: y, zIndex: Math.round(depth(centroid(sh.poly), view) + 1000) }}>
            <Pin el={e} selected={selectedId === e.id} onSelect={() => onSelect(e.id)} stem={sh.h ? 18 + rise * 10 : 14} />
          </div>
        );
      })}

      <StageControls className="absolute" style={{ bottom: Math.max(16, padBottom - 64), right: padRight > 24 ? padRight + 8 : 16 }}
        onRotate={(d) => turnTo(angle + d)} onZoom={(f) => setZoom((z) => Math.min(2.4, Math.max(0.6, z * f)))} onReset={() => { turnTo(-28); setZoom(1); }} />
    </div>
  );
}
