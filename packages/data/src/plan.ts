/**
 * Schematischer Plan eines Areals: Baukörper und Flächen in Metern, x und y in Planachsen (nicht zwingend Nord).
 * Liegen Gebäude weit auseinander (Turnhalle über dem Bach, Kindergarten über der Strasse),
 * rückt `composePlan` die Gruppen zusammen und setzt einen Planbruch mit der echten Distanz – wie im Architekturplan.
 */

export type P2 = [number, number];

export interface SchematicShape {
  poly: P2[];
  /** Firsthöhe in Metern; 0 = Fläche ohne Höhe (Platz, Wiese, Parkplatz). */
  h: number;
  floors?: number;
  roof?: "flat" | "gable";
  facade?: "plaster" | "wood" | "concrete";
  court?: boolean;
  /** Ort, zu dem der Körper gehört (mehrteilige Gebäude). Fehlt: der Schlüssel selbst. */
  of?: string;
  /** Nachbarbau: nur Kulisse, ohne Code und nicht wählbar. */
  context?: boolean;
  /** Art der Fläche, bestimmt das Punktmuster. */
  surface?: "plaza" | "court" | "lawn" | "sand" | "parking" | "yard" | "road";
}

/** Planbruch: Linie quer durch die verkürzte Lücke, mit der echten Distanz. */
export interface PlanBreak { a: P2; b: P2; meters: number }

export interface PlanDecor { trees: [number, number, number][]; paths: P2[][]; benches: [number, number, number][] }

export interface SchematicPlan {
  shapes: Record<string, SchematicShape>;
  decor: PlanDecor;
  /** Ausdehnung in Metern. */
  w: number;
  d: number;
  /** Richtung Nord in Grad, im Uhrzeigersinn ab Plan-oben (−y). */
  north: number;
  breaks: PlanBreak[];
}

export const rect = (x: number, y: number, w: number, d: number): P2[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];

interface Box { x0: number; y0: number; x1: number; y1: number }
const boxOf = (poly: P2[]): Box => ({
  x0: Math.min(...poly.map((p) => p[0])), y0: Math.min(...poly.map((p) => p[1])),
  x1: Math.max(...poly.map((p) => p[0])), y1: Math.max(...poly.map((p) => p[1])),
});
const union = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const gapXY = (a: Box, b: Box) => ({ gx: Math.max(0, b.x0 - a.x1, a.x0 - b.x1), gy: Math.max(0, b.y0 - a.y1, a.y0 - b.y1) });
const gapOf = (a: Box, b: Box) => { const { gx, gy } = gapXY(a, b); return Math.hypot(gx, gy); };
const inBox = (p: P2, b: Box, pad = 0) => p[0] >= b.x0 - pad && p[0] <= b.x1 + pad && p[1] >= b.y0 - pad && p[1] <= b.y1 + pad;

/** Abstand, ab dem zwei Gruppen getrennt gelten, und ab dem sie zusammengerückt werden. */
export const CLUSTER_GAP = 15;
export const BREAK_FROM = 25;
const BREAK_TO = 12;
const MARGIN = 4;

/**
 * Gruppiert die Körper nach Abstand, rückt ferne Gruppen bis auf 12 m an die Hauptgruppe heran
 * und verschiebt alles auf den Ursprung. Bäume und Wege wandern mit ihrer Gruppe.
 */
export function composePlan(input: { shapes: Record<string, SchematicShape>; decor: PlanDecor; north: number }): SchematicPlan {
  const keys = Object.keys(input.shapes);
  const boxes = new Map(keys.map((k) => [k, boxOf(input.shapes[k]!.poly)]));
  // Gruppen: Körper, die näher als CLUSTER_GAP beieinander liegen
  const parent = new Map(keys.map((k) => [k, k]));
  const find = (k: string): string => { let r = k; while (parent.get(r) !== r) r = parent.get(r)!; return r; };
  for (const a of keys) for (const b of keys) if (a < b && gapOf(boxes.get(a)!, boxes.get(b)!) < CLUSTER_GAP) parent.set(find(a), find(b));
  const groups = new Map<string, string[]>();
  for (const k of keys) groups.set(find(k), [...(groups.get(find(k)) ?? []), k]);
  const list = [...groups.values()];
  const area = (g: string[]) => g.reduce((s, k) => { const b = boxes.get(k)!; return s + (b.x1 - b.x0) * (b.y1 - b.y0) * (input.shapes[k]!.h > 0 ? 3 : 1); }, 0);
  list.sort((a, b) => area(b) - area(a));
  const shift = new Map<string, P2>();
  const breaks: PlanBreak[] = [];
  // Distanzen zählen zwischen eigenen Orten; Nachbarbauten und Strassen sind nur Kulisse.
  const real = (k: string) => !input.shapes[k]!.context;
  const placed: Box[] = list[0]!.filter(real).map((k) => boxes.get(k)!);
  const groupBoxes: { box: Box; d: P2 }[] = [{ box: list[0]!.map((k) => boxes.get(k)!).reduce(union), d: [0, 0] }];
  for (const k of list[0]!) shift.set(k, [0, 0]);
  const rest = list.slice(1);
  while (rest.length) {
    // nächste Gruppe zuerst
    let best = 0, bestGap = Infinity;
    rest.forEach((g, i) => { const gb = g.map((k) => boxes.get(k)!).reduce(union); if (!placed.length) return; const gap = Math.min(...placed.map((p) => gapOf(p, gb))); if (gap < bestGap) { bestGap = gap; best = i; } });
    const g = rest.splice(best, 1)[0]!;
    const gb = g.map((k) => boxes.get(k)!).reduce(union);
    let d: P2 = [0, 0];
    if (bestGap > BREAK_FROM && bestGap < Infinity) {
      const near = placed.reduce((a, p) => (gapOf(p, gb) < gapOf(a, gb) ? p : a));
      const { gx, gy } = gapXY(near, gb);
      const cut = bestGap - BREAK_TO;
      if (gx >= gy) d = [gb.x0 > near.x1 ? -Math.min(cut, gx - BREAK_TO) : Math.min(cut, gx - BREAK_TO), 0];
      else d = [0, gb.y0 > near.y1 ? -Math.min(cut, gy - BREAK_TO) : Math.min(cut, gy - BREAK_TO)];
      const moved: Box = { x0: gb.x0 + d[0], x1: gb.x1 + d[0], y0: gb.y0 + d[1], y1: gb.y1 + d[1] };
      // Bruchlinie mitten in der neuen Lücke, so breit wie die beiden Gruppen sich gegenüberstehen
      if (d[1] !== 0) {
        const y = d[1] < 0 ? (near.y1 + moved.y0) / 2 : (moved.y1 + near.y0) / 2;
        const [x0, x1] = span(near.x0, near.x1, moved.x0, moved.x1);
        breaks.push({ a: [x0, y], b: [x1, y], meters: Math.round(bestGap) });
      } else {
        const x = d[0] < 0 ? (near.x1 + moved.x0) / 2 : (moved.x1 + near.x0) / 2;
        const [y0, y1] = span(near.y0, near.y1, moved.y0, moved.y1);
        breaks.push({ a: [x, y0], b: [x, y1], meters: Math.round(bestGap) });
      }
    }
    for (const k of g) { shift.set(k, d); const b = boxes.get(k)!; if (real(k)) placed.push({ x0: b.x0 + d[0], x1: b.x1 + d[0], y0: b.y0 + d[1], y1: b.y1 + d[1] }); }
    groupBoxes.push({ box: gb, d });
  }
  // Umgebung wandert mit der Gruppe, in deren Nähe sie liegt
  const moveOf = (p: P2): P2 | null => {
    for (const gbx of groupBoxes) if (inBox(p, gbx.box, 8)) return gbx.d;
    return null;
  };
  const trees = input.decor.trees.flatMap(([x, y, s]) => { const d = moveOf([x, y]); return d ? [[x + d[0], y + d[1], s] as [number, number, number]] : []; });
  const paths = input.decor.paths.flatMap((poly) => { const b = boxOf(poly); const d = moveOf([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); return d ? [poly.map(([x, y]) => [x + d[0], y + d[1]] as P2)] : []; });
  const benches = input.decor.benches.flatMap(([x, y, r]) => { const d = moveOf([x, y]); return d ? [[x + d[0], y + d[1], r] as [number, number, number]] : []; });
  const shapes: Record<string, SchematicShape> = {};
  for (const k of keys) { const d = shift.get(k)!; shapes[k] = { ...input.shapes[k]!, poly: input.shapes[k]!.poly.map(([x, y]) => [x + d[0], y + d[1]] as P2) }; }
  // auf den Ursprung, mit Rand
  const all = Object.values(shapes).map((s) => boxOf(s.poly)).reduce(union);
  const ox = all.x0 - MARGIN, oy = all.y0 - MARGIN;
  const mv = (p: P2): P2 => [p[0] - ox, p[1] - oy];
  for (const k of keys) shapes[k] = { ...shapes[k]!, poly: shapes[k]!.poly.map(mv) };
  return {
    shapes,
    decor: { trees: trees.map(([x, y, s]) => [x - ox, y - oy, s]), paths: paths.map((p) => p.map(mv)), benches: benches.map(([x, y, r]) => [x - ox, y - oy, r]) },
    w: all.x1 - all.x0 + 2 * MARGIN, d: all.y1 - all.y0 + 2 * MARGIN, north: input.north,
    breaks: breaks.map((b) => ({ ...b, a: mv(b.a), b: mv(b.b) })),
  };
}

/** Strecke, auf der sich zwei Gruppen gegenüberstehen, etwas verlängert; ohne Überlappung mittig 14 m. */
function span(a0: number, a1: number, b0: number, b1: number): [number, number] {
  const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
  if (hi - lo >= 8) return [lo - 4, hi + 4];
  const m = (Math.max(a0, b0) + Math.min(a1, b1)) / 2;
  return [m - 7, m + 7];
}

/** Bounding Box einer Fläche (für Zeichnen und Treffer). */
export const shapeBox = (s: SchematicShape) => boxOf(s.poly);

/** Plan-Richtung (Einheitsvektor) zu einer Himmelsrichtung in Grad. */
export function planDir(bearing: number, north: number): P2 {
  const a = ((bearing + north) * Math.PI) / 180;
  return [Math.sin(a), -Math.cos(a)];
}
