import { describe, expect, it } from "vitest";
import { nextCode, siteCodeFrom, validateSiteDraft, type SiteDraft } from "./site";
import type { Location } from "./schemas";

const draft = (patch: Partial<SiteDraft> = {}): SiteDraft => ({
  name: "Schulanlage Roggwil", code: "ROG", address: "St. Gallerstrasse 58, 9325 Roggwil TG", point: { lat: 47.5, lon: 9.397 },
  buildings: [
    { key: "g-643972", name: "Altes Schulhaus", code: "B01", egid: "643972", point: { lat: 47.5, lon: 9.397 }, addresses: ["St. Gallerstrasse 58"], geoSource: "gwr" },
    { key: "m-1", name: "Velounterstand", code: "B02", egid: null, point: { lat: 47.5, lon: 9.398 }, addresses: [], geoSource: "manual" },
  ],
  zones: [{ key: "z-1", name: "Pausenplatz", code: "Z01" }],
  ...patch,
});
const existing = (patch: Partial<Location>): Location => ({
  id: "x", orgId: "o", createdAt: "", updatedAt: "", version: 0, parentId: null, type: "building", name: "Bestehend", code: "X01",
  archivedAt: null, egid: null, point: null, addresses: [], geoSource: null, geoRetrievedAt: null, ...patch,
});

describe("Standort-Onboarding", () => {
  it("akzeptiert einen vollständigen Entwurf", () => {
    expect(validateSiteDraft(draft()).ok).toBe(true);
  });
  it("verlangt mindestens ein Gebäude oder eine Zone", () => {
    const r = validateSiteDraft(draft({ buildings: [], zones: [] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ target: "site", field: "list" });
  });
  it("findet doppelte Codes, auch gegen Bestand und ohne Gross-/Kleinschreibung", () => {
    const r = validateSiteDraft(draft({ zones: [{ key: "z-1", name: "Platz", code: "b01" }] }), [existing({ code: "ROG", type: "site" })]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problems).toContainEqual(expect.objectContaining({ target: "site", field: "code" }));
      expect(r.problems).toContainEqual(expect.objectContaining({ target: "z-1", field: "code" }));
    }
  });
  it("lässt dasselbe amtliche Gebäude nicht zweimal zu", () => {
    const r = validateSiteDraft(draft(), [existing({ egid: "643972", name: "Schulhaus A" })]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ target: "g-643972", field: "egid", message: expect.stringContaining("Schulhaus A") });
    expect(validateSiteDraft(draft(), [existing({ egid: "643972", archivedAt: "2026-01-01" })]).ok).toBe(true);
  });
  it("hängt Feldfehler an die richtige Zeile", () => {
    const d = draft();
    d.buildings[1]!.name = "  ";
    const r = validateSiteDraft(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems[0]).toMatchObject({ target: "m-1", field: "name" });
  });
  it("verlangt bei amtlichen Gebäuden eine gültige EGID", () => {
    const d = draft();
    d.buildings[0]!.egid = "12x";
    expect(validateSiteDraft(d).ok).toBe(false);
  });
  it("schlägt freie Codes und Standortkürzel vor", () => {
    expect(nextCode("B", ["B01", "b02", "Z01"])).toBe("B03");
    expect(siteCodeFrom("9325 Roggwil TG".replace(/^\d+\s*/, ""))).toBe("ROG");
    expect(siteCodeFrom("Zürich")).toBe("ZUR");
  });
});
