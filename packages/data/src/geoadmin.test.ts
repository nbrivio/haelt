import { describe, expect, it, vi } from "vitest";
import { GeoAdminClient, GeoServiceError, boundsAround, distanceMeters, isSelectable, parseAddressSearch, parseGwrIdentify, spanMeters } from "./geoadmin";
import { identifyRoggwil, searchRoggwil } from "./__fixtures__/geoadmin";

describe("Adresssuche (SearchServer)", () => {
  it("liest Adresse, Ort, EGID und WGS84-Koordinate; übergeht Fremdes", () => {
    const hits = parseAddressSearch(searchRoggwil);
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ label: "St. Gallerstrasse 58, 9325 Roggwil TG", street: "St. Gallerstrasse 58", place: "9325 Roggwil TG", egid: "643972", point: { lat: 47.50017, lon: 9.39716 } });
  });
  it("meldet ein unerwartetes Format", () => {
    expect(() => parseAddressSearch({ nope: true })).toThrow(GeoServiceError);
  });
});

describe("Gebäuderegister (identify)", () => {
  const b = parseGwrIdentify(identifyRoggwil);
  it("fasst Eingänge je EGID zusammen", () => {
    const school = b.find((x) => x.egid === "643972")!;
    expect(school.addresses).toEqual(["St. Gallerstrasse 58, 9325 Roggwil TG", "St. Gallerstrasse 58a, 9325 Roggwil TG"]);
    expect(school.category).toBe("Schulgebäude");
    expect(school).toMatchObject({ area: 812, floors: 3, status: "existing", officialName: null });
  });
  it("übernimmt amtliche Bezeichnungen lesbar und filtert Abgebrochenes", () => {
    expect(b.find((x) => x.egid === "400042047")?.officialName).toBe("Turnhalle");
    expect(b.find((x) => x.egid === "400088888")?.officialName).toBe("unterirdisches Gebäude");
    expect(b.find((x) => x.egid === "400088888")?.category).toBe("Gebäude ohne Wohnnutzung");
    expect(b.filter(isSelectable).map((x) => x.egid)).not.toContain("400099999");
    expect(b.some((x) => x.egid === "abc")).toBe(false);
  });
});

describe("Client", () => {
  const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  it("fragt erst ab 3 Zeichen, nutzt den Cache und baut eine korrekte URL", async () => {
    const f = vi.fn(() => ok(searchRoggwil));
    const c = new GeoAdminClient(f);
    expect(await c.searchAddress("St")).toEqual([]);
    await c.searchAddress("St. Gallerstrasse 58 Roggwil");
    await c.searchAddress("St. Gallerstrasse 58  Roggwil");
    expect(f).toHaveBeenCalledTimes(1);
    const url = (f.mock.calls[0] as unknown as [string])[0];
    expect(url).toContain("/ech/SearchServer?type=locations&origins=address");
    expect(url).toContain("sr=4326");
  });
  it("holt Gebäude mit einer einzigen Envelope-Abfrage und lehnt zu grosse Ausschnitte ab", async () => {
    const f = vi.fn(() => ok(identifyRoggwil));
    const c = new GeoAdminClient(f);
    const box = boundsAround({ lat: 47.5, lon: 9.397 }, 150);
    expect(Math.round(spanMeters(box))).toBe(300);
    expect((await c.buildingsIn(box)).length).toBeGreaterThan(3);
    const url = (f.mock.calls[0] as unknown as [string])[0];
    expect(url).toContain("geometryType=esriGeometryEnvelope");
    expect(url).toContain("layers=all:ch.bfs.gebaeude_wohnungs_register");
    await expect(c.buildingsIn(boundsAround({ lat: 47.5, lon: 9.397 }, 2000))).rejects.toThrow(/zu gross/);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("übersetzt Netz- und Lastfehler", async () => {
    await expect(new GeoAdminClient(() => Promise.reject(new TypeError("offline"))).searchAddress("Bahnhofstrasse")).rejects.toMatchObject({ kind: "network" });
    await expect(new GeoAdminClient(() => Promise.resolve({ ok: false, status: 429, json: async () => ({}) })).searchAddress("Bahnhofstrasse")).rejects.toMatchObject({ kind: "rateLimit" });
  });
  it("misst Distanzen plausibel", () => {
    expect(Math.round(distanceMeters({ lat: 47.5, lon: 9.39 }, { lat: 47.501, lon: 9.39 }))).toBe(111);
  });
});
