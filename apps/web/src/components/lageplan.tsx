"use client";
import type { SchematicShape } from "@a-real/data";
import type { ArealElement } from "@/lib/areal";
import { cx } from "./ui";

type Pt = [number, number];

/**
 * Lageplan: flache Grundflächen statt Bühne. Zeigt, wo etwas liegt und wo etwas offen ist.
 * Reines SVG, sofort da, mit Tastatur bedienbar. Ohne Grundformen (eingerichtete Areale) aus den Koordinaten.
 */
export function Lageplan({ elements, shapes, bounds, selectedId, onSelect, compact = false, className }: {
  elements: ArealElement[]; shapes?: Record<string, SchematicShape>; bounds?: { w: number; d: number };
  selectedId?: string | null; onSelect?(id: string): void; compact?: boolean; className?: string;
}) {
  const placed = layout(elements, shapes, bounds);
  if (!placed) return null;
  const { items, w, d } = placed;
  const pad = 4;
  const fs = compact ? Math.max(w, d * 1.5) / 22 : Math.max(w, d * 1.5) / 26;
  return (
    <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${d + pad * 2}`} role={onSelect ? "group" : "img"} aria-label="Lageplan des Areals"
      className={cx("block h-auto w-full", className)} style={{ fontFamily: "var(--ar-font-mono)" }}>
      {items.map(({ el, poly, cx: x, cy: y }) => {
        const sel = el.id === selectedId;
        const zone = el.type === "zone";
        const hot = el.status.critical > 0 || el.status.overdue > 0;
        const label = `${el.name}, ${el.code}: ${el.status.open ? `${el.status.open} offen${hot ? ", dringend" : ""}` : "nichts offen"}`;
        const act = onSelect ? { role: "button", tabIndex: 0, "aria-pressed": sel, onClick: () => onSelect(el.id),
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(el.id); } } } : {};
        return (
          <g key={el.id} {...act} aria-label={label} className={cx(onSelect && "cursor-pointer outline-none [&:focus-visible>polygon]:stroke-[var(--ar-ui-focus)] [&:hover>polygon]:fill-[var(--ar-ui-selected)]")}>
            <title>{label}</title>
            <polygon points={poly.map((p) => p.join(",")).join(" ")} vectorEffect="non-scaling-stroke"
              fill={sel ? "var(--ar-ui-accent)" : zone ? "transparent" : "var(--ar-ui-surface)"}
              stroke={sel ? "var(--ar-ui-text)" : "var(--ar-ui-control)"} strokeWidth={sel ? 2 : 1} strokeDasharray={zone && !sel ? "4 3" : undefined} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight={500} fill={sel ? "#161B19" : "var(--ar-ui-text-muted)"}>{el.code}</text>
            {!compact && el.status.open > 0 && (
              <g transform={`translate(${x} ${y + fs * 1.35})`}>
                <rect x={-fs * 2.1} y={-fs * 0.66} width={fs * 4.2} height={fs * 1.32} rx={fs * 0.66} fill={hot ? "var(--ar-danger)" : "var(--ar-ui-text)"} />
                <text textAnchor="middle" dominantBaseline="central" fontSize={fs * 0.8} fontWeight={500} fill="var(--ar-ui-surface)" style={{ fontFamily: "var(--ar-font-body)" }}>{el.status.open} offen</text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function layout(elements: ArealElement[], shapes?: Record<string, SchematicShape>, bounds?: { w: number; d: number }) {
  const center = (poly: Pt[]) => ({ cx: poly.reduce((s, p) => s + p[0], 0) / poly.length, cy: poly.reduce((s, p) => s + p[1], 0) / poly.length });
  if (shapes && bounds && elements.some((e) => shapes[e.id])) {
    const items = elements.filter((e) => shapes[e.id]).map((el) => ({ el, poly: shapes[el.id]!.poly as Pt[], ...center(shapes[el.id]!.poly as Pt[]) }));
    return { items, w: bounds.w, d: bounds.d };
  }
  // Eingerichtete Areale: Lage aus den Koordinaten, Gebäude als gleich grosse Flächen (keine echten Grundrisse).
  const pts = elements.filter((e) => e.location.point);
  if (pts.length < 1) return null;
  const lat0 = pts.reduce((s, e) => s + e.location.point!.lat, 0) / pts.length;
  const xy = pts.map((el) => ({ el, x: el.location.point!.lon * 111320 * Math.cos((lat0 * Math.PI) / 180), y: -el.location.point!.lat * 110540 }));
  const minX = Math.min(...xy.map((p) => p.x)), maxX = Math.max(...xy.map((p) => p.x)), minY = Math.min(...xy.map((p) => p.y)), maxY = Math.max(...xy.map((p) => p.y));
  const span = Math.max(maxX - minX, maxY - minY, 40);
  const bw = span / 5, bd = span / 8;
  const items = xy.map(({ el, x, y }) => {
    const px = x - minX + bw, py = y - minY + bd;
    const poly: Pt[] = [[px - bw / 2, py - bd / 2], [px + bw / 2, py - bd / 2], [px + bw / 2, py + bd / 2], [px - bw / 2, py + bd / 2]];
    return { el, poly, cx: px, cy: py };
  });
  return { items, w: maxX - minX + bw * 2, d: maxY - minY + bd * 2 };
}
