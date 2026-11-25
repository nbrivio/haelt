import { GeoAdminClient } from "@a-real/data";
import type { GeoPoint } from "@a-real/domain";

/** Ein Client pro Browser-Sitzung, damit der Antwort-Cache greift und der Dienst geschont wird. */
let client: GeoAdminClient | null = null;
export const geo = () => (client ??= new GeoAdminClient());

type Ring = number[][];
export type Footprint = { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };

function inRing(p: GeoPoint, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number];
    const [xj, yj] = ring[j] as [number, number];
    if (yi > p.lat !== yj > p.lat && p.lon < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Liegt ein Punkt im Grundriss (Löcher berücksichtigt)? */
export function inFootprint(p: GeoPoint, f: Footprint): boolean {
  const polys = f.type === "Polygon" ? [f.coordinates] : f.coordinates;
  return polys.some(([outer, ...holes]) => !!outer && inRing(p, outer) && !holes.some((h) => inRing(p, h)));
}
/** Schwerpunkt der Eckpunkte; reicht, um ein Gebäude ohne Registereintrag zu verorten. */
export function centroid(f: Footprint): GeoPoint {
  const pts = (f.type === "Polygon" ? f.coordinates[0] : f.coordinates[0]?.[0]) ?? [];
  const n = Math.max(pts.length, 1);
  return { lon: pts.reduce((s, p) => s + (p[0] ?? 0), 0) / n, lat: pts.reduce((s, p) => s + (p[1] ?? 0), 0) / n };
}
