import { describe, expect, it } from "vitest";
import { safeNext } from "./auth";

describe("Anmeldung", () => {
  it("führt nach der Anmeldung nur auf Seiten dieser App", () => {
    expect(safeNext("/auftraege?f=team")).toBe("/auftraege?f=team");
    expect(safeNext("/inventar/objekt?id=a1")).toBe("/inventar/objekt?id=a1");
    for (const bad of ["https://boese.example", "//boese.example", "/\\boese.example", "/login", "/login?weiter=/x", "javascript:alert(1)", "", null, undefined]) {
      expect(safeNext(bad)).toBe("/");
    }
  });
});
