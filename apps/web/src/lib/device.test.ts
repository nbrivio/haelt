import { describe, expect, it } from "vitest";
import { needsPerson } from "./device";

const s = (since: string, activeAt = since) => ({ personId: "a", since, activeAt });
const now = new Date("2026-11-26T06:40:00");

describe("Wer arbeitet?", () => {
  it("fragt ohne Person oder bei unbekannter Person", () => {
    expect(needsPerson("persoenlich", null, ["a"], now)).toBe(true);
    expect(needsPerson("persoenlich", s("2026-11-26T06:00:00"), ["b"], now)).toBe(true);
  });
  it("geteilt: nach 30 Minuten ohne Bedienung", () => {
    expect(needsPerson("geteilt", s("2026-11-26T05:00:00", "2026-11-26T06:15:00"), ["a"], now)).toBe(false);
    expect(needsPerson("geteilt", s("2026-11-26T05:00:00", "2026-11-26T06:05:00"), ["a"], now)).toBe(true);
  });
  it("pro Schicht: beim ersten Öffnen am Tag", () => {
    expect(needsPerson("schicht", s("2026-11-25T15:00:00"), ["a"], now)).toBe(true);
    expect(needsPerson("schicht", s("2026-11-26T05:50:00", "2026-11-26T05:51:00"), ["a"], now)).toBe(false);
  });
  it("persönlich: fragt nie", () => {
    expect(needsPerson("persoenlich", s("2026-11-20T05:00:00"), ["a"], now)).toBe(false);
  });
});
