import { describe, expect, it } from "vitest";
import { centroid, depth, project, signedArea, visibleSides, type P2 } from "./iso";

const sq: P2[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
const v0 = { angle: 0, cx: 5, cy: 5 };

describe("Isometrie", () => {
  it("projiziert Höhe nach oben", () => {
    expect(project([5, 5], 0, v0)).toEqual([0, 0]);
    expect(project([5, 5], 10, v0)[1]).toBe(-10);
  });
  it("zeigt bei einem Quader genau zwei Seiten, unabhängig von der Umlaufrichtung", () => {
    expect(visibleSides(sq, 5, v0)).toHaveLength(2);
    expect(visibleSides([...sq].reverse(), 5, v0)).toHaveLength(2);
    expect(visibleSides(sq, 5, { ...v0, angle: 30 })).toHaveLength(2);
  });
  it("Tiefe wächst Richtung Betrachter, Fläche und Schwerpunkt stimmen", () => {
    expect(depth([10, 10], v0)).toBeGreaterThan(depth([0, 0], v0));
    expect(Math.abs(signedArea(sq))).toBe(100);
    expect(centroid(sq)).toEqual([5, 5]);
  });
});
