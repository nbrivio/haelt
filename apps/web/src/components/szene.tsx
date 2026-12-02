"use client";
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/**
 * Kleine Szenen in Punktoptik für leere Seiten und Fehler (ADR 0030): gleiche Sprache wie die Bühne,
 * mit einem Augenzwinkern. Reines SVG, currentColor für Linien, Lime als einziger Akzent.
 * Leichte Bewegung (Besen wischt, Staub tanzt, Dampf steigt); «Bewegung reduzieren» hält alles an.
 */
export type Motiv = "besen" | "leiter" | "kaffee" | "schaufel" | "funkloch";

type Dot = [number, number, number?];
const line = (out: Dot[], x1: number, y1: number, x2: number, y2: number, step = 4.2, r?: number) => {
  const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
  for (let i = 0; i <= n; i++) out.push([x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, r]);
};
const box = (out: Dot[], x: number, y: number, w: number, h: number, step = 4.2, r?: number) => {
  for (let a = 0; a <= w; a += step) for (let b = 0; b <= h; b += step) out.push([x + a, y + b, r]);
};
const arc = (out: Dot[], cx: number, cy: number, rad: number, from: number, to: number, step = 4.2, r?: number) => {
  const n = Math.max(2, Math.round((Math.abs(to - from) * rad) / step));
  for (let i = 0; i <= n; i++) { const t = from + ((to - from) * i) / n; out.push([cx + Math.cos(t) * rad, cy + Math.sin(t) * rad, r]); }
};
const ground = (out: Dot[], y = 142) => { for (let x = 14; x <= 226; x += 6) out.push([x, y, 1.1]); };

function draw(m: Motiv) {
  const ink: Dot[] = [], lime: Dot[] = [], moving: Dot[] = [], swing: Dot[] = [];
  ground(ink);
  if (m === "besen") {
    // Besen schräg, Borsten in Lime, ein Häufchen Staub
    line(swing, 150, 40, 112, 120, 4.4, 1.7);
    for (let i = 0; i < 7; i++) line(lime, 104 + i * 4, 118 + i * 0.6, 92 + i * 5.2, 140, 3.6, 1.8);
    box(ink, 60, 132, 14, 6, 4, 1.6); box(ink, 64, 126, 6, 5, 4, 1.6);
    for (const [x, y] of [[48, 120], [56, 110], [44, 102], [70, 112], [62, 98]]) moving.push([x!, y!, 1.3]);
  } else if (m === "leiter") {
    // Leiter an der Wand, oben eine Lampe, die flackert
    box(ink, 150, 30, 60, 110, 7, 1.2);
    line(ink, 96, 140, 136, 36, 4.2, 1.7); line(ink, 118, 140, 156, 38, 4.2, 1.7);
    for (let i = 1; i < 8; i++) { const t = i / 8; line(ink, 96 + 40 * t, 140 - 104 * t, 118 + 38 * t, 140 - 102 * t, 4.4, 1.5); }
    arc(lime, 176, 52, 10, Math.PI, Math.PI * 2, 3.6, 1.8); line(lime, 166, 52, 186, 52, 3.6, 1.8);
    for (const [x, y] of [[176, 70], [170, 78], [182, 78]]) moving.push([x!, y!, 1.5]);
  } else if (m === "kaffee") {
    // Bank mit Tasse: alles erledigt
    line(ink, 60, 112, 180, 112, 4.2, 1.8); line(ink, 60, 120, 180, 120, 4.2, 1.6);
    line(ink, 70, 120, 70, 142, 4.2, 1.6); line(ink, 170, 120, 170, 142, 4.2, 1.6);
    line(ink, 60, 96, 180, 96, 4.2, 1.5);
    box(lime, 118, 92, 16, 16, 3.6, 1.8); arc(lime, 136, 100, 5, -Math.PI / 2, Math.PI / 2, 3, 1.5);
    for (const [x, y] of [[122, 84], [128, 78], [124, 70], [130, 64]]) moving.push([x!, y!, 1.4]);
  } else if (m === "schaufel") {
    // Schneeschaufel im Haufen, Flocken fallen
    for (let x = 70; x <= 170; x += 4.2) { const h = 28 * Math.sin(((x - 70) / 100) * Math.PI); for (let y = 142 - h; y <= 140; y += 4.2) ink.push([x, y, 1.4]); }
    line(ink, 140, 44, 122, 112, 4.4, 1.7); box(lime, 108, 108, 22, 14, 3.6, 1.8);
    for (const [x, y] of [[60, 50], [90, 30], [180, 40], [200, 70], [40, 80], [160, 20]]) moving.push([x!, y!, 1.5]);
  } else {
    // Funkloch: Antenne mit Wellen, eine fehlt
    line(ink, 120, 60, 120, 140, 4.2, 1.8); line(ink, 104, 140, 120, 100, 4.2, 1.5); line(ink, 136, 140, 120, 100, 4.2, 1.5);
    arc(lime, 120, 60, 14, -Math.PI * 0.85, -Math.PI * 0.15, 3.6, 1.7); arc(ink, 120, 60, 28, -Math.PI * 0.85, -Math.PI * 0.15, 4.2, 1.2);
    for (const [x, y] of [[84, 30], [156, 30]]) moving.push([x!, y!, 1.4]);
  }
  return { ink, lime, moving, swing };
}

export function Szene({ motiv, className }: { motiv: Motiv; className?: string }) {
  const { ink, lime, moving, swing } = draw(motiv);
  const c = (d: Dot, i: number, fill: string) => <circle key={i} cx={d[0].toFixed(1)} cy={d[1].toFixed(1)} r={d[2] ?? 1.4} fill={fill} />;
  return (
    <svg viewBox="0 0 240 160" aria-hidden className={cx("h-auto w-full max-w-[240px] text-muted", className)}>
      <g>{ink.map((d, i) => c(d, i, "currentColor"))}</g>
      <g className="ar-swing" style={{ transformOrigin: "150px 40px" }}>{swing.map((d, i) => c(d, i, "currentColor"))}{motiv === "besen" && lime.map((d, i) => c(d, i, "var(--ar-lime)"))}</g>
      {motiv !== "besen" && <g className={motiv === "leiter" ? "ar-flicker" : undefined}>{lime.map((d, i) => c(d, i, "var(--ar-lime)"))}</g>}
      <g className={motiv === "kaffee" ? "ar-steam" : "ar-drift"}>{moving.map((d, i) => c(d, i, motiv === "schaufel" ? "currentColor" : "var(--ar-mint)"))}</g>
    </svg>
  );
}
