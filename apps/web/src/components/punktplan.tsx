"use client";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { planDir, type PlanBreak, type SchematicShape } from "@a-real/data";
import type { ArealElement } from "@/lib/areal";
import { cx } from "./ui";

type P2 = [number, number];
type P3 = [number, number, number];
const COS = Math.cos(Math.PI / 6);
/** Isometrie: x nach Osten, y nach Süden, z nach oben. Sichtbar sind Süd- und Ostwand und das Dach. */
const pr = ([x, y, z]: P3): P2 => [(x - y) * COS, (x + y) * 0.5 - z];
const unit = ([x, y]: P2): P2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

type Tone = "on" | "work" | "quiet";
const RGB: Record<Tone, string> = { on: "207,242,90", work: "125,232,195", quiet: "84,146,133" };
type Kind = "top" | "roofN" | "light" | "dark" | "ground";
const SHADE: Record<Kind, [string, number]> = { top: ["#10362F", 0.95], roofN: ["#0D302B", 0.5], light: ["#0C2D29", 0.6], dark: ["#071E1B", 0.34], ground: ["none", 0.4] };

interface Face { pts: P2[]; kind: Kind; tone: Tone; o: P2; u: P2; v: P2; floorH?: number }
interface Body { x: number; y: number; w: number; d: number; h: number; floors: number; gable: boolean }

const add = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
function quad(o: P3, u: P3, ul: number, v: P3, vl: number, kind: Kind, tone: Tone, floorH?: number): Face {
  const b = add(o, u, ul);
  return { pts: [pr(o), pr(b), pr(add(b, v, vl)), pr(add(o, v, vl))], kind, tone, o: pr(o), u: unit(pr(u)), v: unit(pr(v)), floorH };
}
function tri(pts: [P3, P3, P3], o: P3, u: P3, kind: Kind, tone: Tone): Face {
  return { pts: pts.map(pr), kind, tone, o: pr(o), u: unit(pr(u)), v: [0, 1] };
}

/** Ein Baukörper: zwei Wände, Flach- oder Satteldach. Fensterreihen pro Stockwerk. */
function faces(b: Body, tone: Tone): Face[] {
  const { x, y, w, d, h } = b;
  if (h <= 0) return [quad([x, y, 0], [1, 0, 0], w, [0, 1, 0], d, "top", tone)];
  const eave = b.gable ? h * 0.7 : h, r = h - eave;
  const fh = b.floors > 0 ? eave / b.floors : undefined;
  const f: Face[] = [
    quad([x, y + d, eave], [1, 0, 0], w, [0, 0, -1], eave, "light", tone, fh),
    quad([x + w, y + d, eave], [0, -1, 0], d, [0, 0, -1], eave, "dark", tone, fh),
  ];
  if (r <= 0) f.push(quad([x, y, h], [1, 0, 0], w, [0, 1, 0], d, "top", tone));
  else if (w >= d) {
    const hd = d / 2, len = Math.hypot(hd, r);
    f.push(tri([[x + w, y + d, eave], [x + w, y, eave], [x + w, y + hd, h]], [x + w, y + d, h], [0, -1, 0], "dark", tone));
    f.push(quad([x, y, eave], [1, 0, 0], w, [0, hd / len, r / len], len, "roofN", tone));
    f.push(quad([x, y + hd, h], [1, 0, 0], w, [0, hd / len, -r / len], len, "top", tone));
  } else {
    const hw = w / 2, len = Math.hypot(hw, r);
    f.push(tri([[x, y + d, eave], [x + w, y + d, eave], [x + hw, y + d, h]], [x, y + d, h], [1, 0, 0], "light", tone));
    f.push(quad([x, y, eave], [0, 1, 0], d, [hw / len, 0, r / len], len, "roofN", tone));
    f.push(quad([x + hw, y, h], [0, 1, 0], d, [hw / len, 0, -r / len], len, "top", tone));
  }
  return f;
}

/** Lage der Baukörper: aus den Grundformen der Demo, sonst aus den Koordinaten (gleich grosse Körper, keine echten Grundrisse). */
function place(elements: ArealElement[], shapes?: Record<string, SchematicShape>, bounds?: { w: number; d: number }): { items: { el: ArealElement | null; body: Body; part: boolean }[]; w: number; d: number } | null {
  if (shapes && bounds && elements.some((e) => Object.entries(shapes).some(([k, s]) => (s.of ?? k) === e.id))) {
    // Mehrteilige Gebäude (ADR 0028): jeder Körper gehört zu seinem Ort; Nachbarbauten nur als Kulisse.
    const items = Object.entries(shapes).flatMap(([k, s]) => {
      const el = s.context ? null : elements.find((e) => e.id === (s.of ?? k));
      if (el === undefined || (s.context && s.h === 0)) return [];
      const xs = s.poly.map((p) => p[0]), ys = s.poly.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      return [{ el, part: !!s.of, body: { x, y, w: Math.max(...xs) - x, d: Math.max(...ys) - y, h: s.h, floors: s.floors ?? 0, gable: s.roof === "gable" } as Body }];
    });
    return { items, w: bounds.w, d: bounds.d };
  }
  const pts = elements.filter((e) => e.location.point);
  if (!pts.length) return null;
  const lat0 = pts.reduce((s, e) => s + e.location.point!.lat, 0) / pts.length;
  const xy = pts.map((el) => ({ el, x: el.location.point!.lon * 111320 * Math.cos((lat0 * Math.PI) / 180), y: -el.location.point!.lat * 110540 }));
  const minX = Math.min(...xy.map((p) => p.x)), maxX = Math.max(...xy.map((p) => p.x)), minY = Math.min(...xy.map((p) => p.y)), maxY = Math.max(...xy.map((p) => p.y));
  const span = Math.max(maxX - minX, maxY - minY, 40);
  const bw = span / 5, bd = span / 8;
  const items = xy.map(({ el, x, y }) => ({ el, body: { x: x - minX + bw / 2, y: y - minY + bd / 2, w: bw, d: bd, h: el.type === "zone" ? 0 : span / 9, floors: el.type === "zone" ? 0 : 3, gable: false } as Body }));
  return { items: items.map((i) => ({ ...i, part: false })), w: maxX - minX + bw * 2, d: maxY - minY + bd * 2 };
}

/**
 * Punktplan (ADR 0016): das Areal als Baukörper aus Punkten. Gewählt = Lime, Arbeit offen = Mint, sonst gedämpft.
 * Reines SVG auf Tiefgrün, mit Tastatur bedienbar. Punkte bleiben in jeder Grösse gleich gross.
 */
export function Punktplan({ elements, shapes, bounds, selectedId, onSelect, labels = false, marks = false, className }: {
  elements: ArealElement[]; shapes?: Record<string, SchematicShape>; bounds?: { w: number; d: number; north?: number; breaks?: PlanBreak[] };
  selectedId?: string | null; onSelect?(id: string): void; labels?: boolean;
  /** Planzeichen wie auf der Anmeldeseite (Benchmark 01.12.): Codes an Führungslinien, Nordpfeil, Massstab, dezente Hilfslinien. */
  marks?: boolean; className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const box = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState(480);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e!.contentRect.width > 0) setPx(e!.contentRect.width); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scene = useMemo(() => {
    const placed = place(elements, shapes, bounds);
    if (!placed) return null;
    const { items, w, d } = placed;
    const maxH = Math.max(0, ...items.map((i) => i.body.h));
    const m = Math.max(w, d) * 0.04;
    const vb = { x: -(d + m) * COS, y: -maxH - m - (labels || marks ? m * 1.5 : 0) - (marks ? m * 1.2 : 0), w: (w + d + 2 * m) * COS, h: 0 };
    vb.h = (w + d) / 2 + m - vb.y;
    const sorted = [...items].sort((a, b) => Number(a.body.h > 0) - Number(b.body.h > 0) || a.body.x + a.body.w / 2 + a.body.y + a.body.d / 2 - (b.body.x + b.body.w / 2 + b.body.y + b.body.d / 2));
    return { sorted, w, d, m, vb };
  }, [elements, shapes, bounds, labels, marks]);
  if (!scene) return null;
  const { sorted, w, d, m, vb } = scene;
  const k = vb.w / px; // Einheiten pro Bildschirmpixel
  let n = 0;
  const draw = (f: Face) => {
    const id = `${uid}${n++}`;
    const [shade, alpha] = SHADE[f.kind];
    const g = (f.kind === "ground" ? 9 : 6) * k;
    const mat = `matrix(${f.u[0].toFixed(4)},${f.u[1].toFixed(4)},${f.v[0].toFixed(4)},${f.v[1].toFixed(4)},${f.o[0].toFixed(2)},${f.o[1].toFixed(2)})`;
    const points = f.pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
    const win = f.floorH ? 13 * k : 0;
    return (
      <g key={id}>
        <defs>
          <pattern id={`d${id}`} width={g} height={g} patternUnits="userSpaceOnUse" patternTransform={mat}>
            <circle cx={g / 2} cy={g / 2} r={1.15 * k} fill={`rgba(${RGB[f.tone]},${alpha})`} />
          </pattern>
          {win > 0 && (
            <pattern id={`w${id}`} width={win} height={f.floorH} patternUnits="userSpaceOnUse" patternTransform={mat}>
              <circle cx={win / 2} cy={f.floorH! * 0.45} r={Math.min(2.2 * k, f.floorH! * 0.3)} fill={`rgba(${RGB[f.tone]},${f.tone === "quiet" ? 0.7 : 1})`} />
            </pattern>
          )}
        </defs>
        {shade !== "none" && <polygon className="s" points={points} fill={shade} vectorEffect="non-scaling-stroke" />}
        <polygon points={points} fill={`url(#d${id})`} />
        {win > 0 && <polygon points={points} fill={`url(#w${id})`} />}
      </g>
    );
  };
  const LINE = "rgba(125,232,195,0.75)", SOFT = "rgba(125,232,195,0.32)", INK = "rgba(164,198,188,0.95)";
  const mono = { fontFamily: "var(--ar-font-mono)" };
  // Hilfslinien: Kanten der Grundfläche, über die Ecken hinaus verlängert, gestrichelt.
  const guide = (a: P3, b: P3) => { const [x1, y1] = pr(a), [x2, y2] = pr(b); return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={SOFT} strokeWidth={k} strokeDasharray={`${3 * k} ${4 * k}`} />; };
  // Nordpfeil: Richtung «−y» in der Projektion. Massstab entlang der Ostachse (axonometrisch, nicht horizontal).
  const north = (() => { const [nx, ny] = planDir(0, bounds?.north ?? 0); const [ax, ay] = pr([nx, ny, 0]), [ox, oy] = pr([0, 0, 0]); return (Math.atan2(ay - oy, ax - ox) * 180) / Math.PI + 90; })();
  const step = Math.max(5, Math.round(Math.max(w, d) / 5 / 5) * 5);
  // Massstab waagrecht in der freien Ecke unten links: ein Meter entlang einer Grundachse ist in dieser Projektion genau eine Einheit lang.
  const sy = vb.y + vb.h - 16 * k, sx = vb.x + 14 * k;
  const s0: P2 = [sx, sy], s1: P2 = [sx + step, sy], s2: P2 = [sx + 2 * step, sy];
  return (
    <div ref={box} className={cx("w-full", className)}>
      <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} role={onSelect ? "group" : "img"} aria-label="Plan des Areals" className="block h-auto w-full">
        {marks && <g aria-hidden>
          {guide([-m * 1.6, -m, 0], [w + m * 1.6, -m, 0])}
          {guide([-m, -m * 1.6, 0], [-m, d + m * 1.6, 0])}
          {guide([w + m, -m * 1.6, 0], [w + m, d + m * 0.4, 0])}
        </g>}
        {draw(quad([-m, -m, 0], [1, 0, 0], w + 2 * m, [0, 1, 0], d + 2 * m, "ground", "quiet"))}
        {shapes && bounds?.breaks?.map((br, i) => {
          // Planbruch: doppelte Linie mit Zacke und echter Distanz
          const [ax, ay] = br.a, [bx, by] = br.b, L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L;
          const at = (f: number, o: number): P2 => pr([ax + (bx - ax) * f + nx * o, ay + (by - ay) * f + ny * o, 0]);
          const line = (o: number) => [at(0, o), at(0.44, o), at(0.48, o + 1.4), at(0.52, o - 1.4), at(0.56, o), at(1, o)].map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" ");
          const [mx, my] = at(0.5, 0);
          const tw = (`${br.meters} m`.length * 7 + 12) * k;
          return (
            <g key={`br-${i}`} aria-hidden style={mono}>
              <polyline points={line(-1.1)} fill="none" stroke={LINE} strokeWidth={k} />
              <polyline points={line(1.1)} fill="none" stroke={LINE} strokeWidth={k} />
              <rect x={mx - tw / 2} y={my - 9 * k} width={tw} height={18 * k} rx={3 * k} fill="rgba(10,39,36,0.92)" />
              <text x={mx} y={my + 0.5 * k} textAnchor="middle" dominantBaseline="central" fontSize={11 * k} fill={INK}>{br.meters} m</text>
            </g>
          );
        })}
        {sorted.map(({ el, body, part }, bi) => {
          if (!el) return <g key={`ctx-${bi}`} aria-hidden opacity={0.55}>{faces(body, "quiet").map(draw)}</g>;
          const sel = el.id === selectedId;
          const tone: Tone = sel ? "on" : el.status.open > 0 ? "work" : "quiet";
          const label = `${el.name}, ${el.code}: ${el.status.open ? `${el.status.open} offen` : "nichts offen"}`;
          const act = onSelect ? { role: "button", tabIndex: 0, "aria-pressed": sel, onClick: () => onSelect(el.id),
            onKeyDown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(el.id); } } } : {};
          const [lx, ly] = pr([body.x + body.w / 2, body.y + body.d / 2, body.h]);
          const cw = (el.code.length * 8.2 + 18) * k;
          return (
            <g key={`${el.id}-${bi}`} {...(part ? { "aria-hidden": true, onClick: act.onClick } : { ...act, "aria-label": label })} className={cx(onSelect && "cursor-pointer outline-none [&:focus-visible_.s]:stroke-lime [&:focus-visible_.s]:[stroke-width:2]")}>
              {!part && <title>{label}</title>}
              {faces(body, tone).map(draw)}
              {!part && marks && !labels && (() => {
                const top = pr([body.x + body.w / 2, body.y + body.d / 2, body.h + Math.max(w, d) * 0.09]);
                const tw = (el.code.length * 7.4 + 12) * k;
                return (
                  <g aria-hidden style={mono}>
                    <line x1={lx} y1={ly} x2={top[0]} y2={top[1]} stroke={sel ? "#CFF25A" : SOFT} strokeWidth={k} />
                    <rect x={top[0] - tw / 2} y={top[1] - 10 * k} width={tw} height={20 * k} rx={3 * k} fill={sel ? "#CFF25A" : "rgba(10,39,36,0.92)"} stroke={sel ? "none" : SOFT} strokeWidth={k} />
                    <text x={top[0]} y={top[1] + 0.5 * k} textAnchor="middle" dominantBaseline="central" fontSize={11.5 * k} fill={sel ? "#0A2724" : INK}>{el.code}</text>
                  </g>
                );
              })()}
              {!part && labels && (el.type !== "zone" || el.status.open > 0 || sel) && (
                <g transform={`translate(${lx} ${ly - 20 * k})`} style={{ fontFamily: "var(--ar-font-mono)" }}>
                  <rect x={-cw / 2} y={-13 * k} width={cw} height={26 * k} rx={4 * k} fill={sel ? "#CFF25A" : "#17413B"} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={13.5 * k} fill={sel ? "#0A2724" : "#F3F6EE"}>{el.code}</text>
                  {el.status.open > 0 && <text x={cw / 2 + 10 * k} dominantBaseline="central" fontSize={13.5 * k} fill="#F3F6EE" style={{ fontFamily: "var(--ar-font-body)" }}>{el.status.open} offen</text>}
                </g>
              )}
            </g>
          );
        })}
        {marks && (
          <g aria-hidden style={mono}>
            <g transform={`translate(${vb.x + vb.w - 22 * k} ${vb.y + 24 * k}) rotate(${north.toFixed(1)})`}>
              <circle r={12 * k} fill="none" stroke={LINE} strokeWidth={k} />
              <line y1={12 * k} y2={-12 * k} stroke={LINE} strokeWidth={k} />
              <path d={`M0 ${-12 * k} L${-4.5 * k} ${3 * k} L0 0 Z`} fill={LINE} />
              <path d={`M0 ${-12 * k} L${4.5 * k} ${3 * k} L0 0 Z`} fill="none" stroke={LINE} strokeWidth={k} />
            </g>
            <text x={vb.x + vb.w - 22 * k} y={vb.y + 50 * k} textAnchor="middle" fontSize={10.5 * k} fill={INK}>N</text>
            <polyline points={`${s0[0]},${s0[1]} ${s2[0]},${s2[1]}`} stroke={LINE} strokeWidth={k} fill="none" />
            <line x1={s0[0]} y1={s0[1]} x2={s1[0]} y2={s1[1]} stroke={LINE} strokeWidth={3 * k} />
            {[s0, s1, s2].map((p, i) => <line key={i} x1={p[0]} y1={p[1] - 4 * k} x2={p[0]} y2={p[1] + 4 * k} stroke={LINE} strokeWidth={k} />)}
            <text x={s0[0]} y={s0[1] - 9 * k} fontSize={10.5 * k} fill={INK}>0</text>
            <text x={s2[0]} y={s2[1] - 9 * k} textAnchor="middle" fontSize={10.5 * k} fill={INK}>{2 * step} m</text>
            {shapes && <text x={s2[0] + 10 * k} y={s2[1] + 3.5 * k} fontSize={10.5 * k} fill={SOFT}>schematisch</text>}
          </g>
        )}
      </svg>
    </div>
  );
}
