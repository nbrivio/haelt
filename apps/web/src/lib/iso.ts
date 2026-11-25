/**
 * Isometrische Projektion für die schematische Areal-Bühne. Reine Mathematik, ohne DOM.
 * Welt: Meter, x nach Osten, y nach Süden, z nach oben. Drehung um die Mitte der Bühne.
 */
export type P2 = [number, number];
const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;

export interface View { angle: number; cx: number; cy: number }

export function rotate([x, y]: P2, v: View): P2 {
  const a = (v.angle * Math.PI) / 180;
  const dx = x - v.cx, dy = y - v.cy;
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
}
/** Bildschirmkoordinate (vor Skalierung). */
export function project(p: P2, z: number, v: View): P2 {
  const [x, y] = rotate(p, v);
  return [(x - y) * COS30, (x + y) * SIN30 - z];
}
/** Tiefe: grösser = näher beim Betrachter. */
export const depth = (p: P2, v: View) => { const [x, y] = rotate(p, v); return x + y; };

export function signedArea(poly: P2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]!, [x2, y2] = poly[(i + 1) % poly.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
export function centroid(poly: P2[]): P2 {
  return [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
}

export interface Side { pts: P2[]; shade: number; depth: number; /** Ecke am Anfang bzw. Ende ist eine echte Kante (kein Bogensegment). */ cornerA: boolean; cornerB: boolean }

/**
 * Sichtbare Seitenflächen eines extrudierten Grundrisses. Rückseiten fallen weg,
 * dadurch braucht es innerhalb eines Gebäudes keine Sortierung. shade 0..1: Lichtseite bis Schattenseite.
 */
export function visibleSides(poly: P2[], h: number, v: View): Side[] {
  const cw = signedArea(poly) > 0; // y nach unten: positive Fläche = im Uhrzeigersinn am Bildschirm
  const out: Side[] = [];
  const dir = (i: number) => { const a = poly[(i + poly.length) % poly.length]!, b = poly[(i + 1) % poly.length]!; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const sharp = (i: number) => { let d = Math.abs(dir(i) - dir(i - 1)); if (d > Math.PI) d = 2 * Math.PI - d; return d > 0.35; };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    const [ax, ay] = rotate(a, v), [bx, by] = rotate(b, v);
    const ex = bx - ax, ey = by - ay;
    // Aussennormale in gedrehten Weltkoordinaten
    const nx = cw ? ey : -ey, ny = cw ? -ex : ex;
    const toViewer = nx + ny; // Betrachter schaut aus Richtung (+1, +1)
    if (toViewer <= 1e-9) continue;
    const len = Math.hypot(nx, ny) || 1;
    // Licht von links oben: Flächen mit Normale nach +y (links unten am Bildschirm) heller
    const shade = 0.5 - 0.5 * ((ny - nx) / len) * 0.9;
    out.push({ pts: [project(a, 0, v), project(b, 0, v), project(b, h, v), project(a, h, v)], shade: Math.min(1, Math.max(0, shade)), depth: (ax + bx + ay + by) / 2, cornerA: sharp(i), cornerB: sharp(i + 1) });
  }
  return out.sort((s, t) => s.depth - t.depth);
}

export const toPath = (pts: P2[]) => `M${pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join("L")}Z`;
