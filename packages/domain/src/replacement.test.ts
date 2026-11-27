import { describe, expect, it } from "vitest";
import { replacement, replacementLabel } from "./replacement";

const now = new Date("2026-11-27T08:00:00Z");
const a = (condition: "unknown" | "good" | "fair" | "poor" | "unsafe", acquiredYear: number | null = null, lifespanYears: number | null = null) => ({ condition, acquiredYear, lifespanYears });

describe("Ersatz", () => {
  it("ist nötig bei mangelhaft oder unsicher, auch ohne Jahre", () => {
    expect(replacement(a("poor"), now)).toMatchObject({ state: "due", reason: "condition", year: null });
    expect(replacement(a("unsafe", 2024, 10), now)).toMatchObject({ state: "due", reason: "condition", year: 2034 });
  });
  it("ist nötig, wenn die Nutzungsdauer erreicht ist", () => {
    expect(replacement(a("good", 2016, 10), now)).toMatchObject({ state: "due", reason: "age", year: 2026 });
    expect(replacement(a("unknown", 1998, 25), now)?.state).toBe("due");
  });
  it("kommt bald: ein Jahr vorher, oder befriedigend nach halber Nutzungsdauer", () => {
    expect(replacement(a("good", 2017, 10), now)).toMatchObject({ state: "soon", reason: "age", year: 2027 });
    expect(replacement(a("fair", 2009, 20), now)).toMatchObject({ state: "soon", reason: "condition", year: 2029 });
    expect(replacement(a("fair", 2020, 20), now)).toBeNull();
  });
  it("bleibt still ohne Angaben oder bei gutem Zustand mit Reserve", () => {
    expect(replacement(a("good"), now)).toBeNull();
    expect(replacement(a("fair"), now)).toBeNull();
    expect(replacement(a("good", 2021, 12), now)).toBeNull();
    expect(replacement(a("good", 2016, null), now)).toBeNull();
  });
  it("benennt den Stand", () => {
    expect(replacementLabel(replacement(a("poor"), now)!)).toBe("Ersatz nötig");
    expect(replacementLabel(replacement(a("good", 2017, 10), now)!)).toBe("Ersatz 2027");
    expect(replacementLabel(replacement(a("fair", 2009, 20), now)!)).toBe("Ersatz bald");
  });
});
