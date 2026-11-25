import { describe, expect, it } from "vitest";
import { cleanAliases, rankBy, searchScore } from "./search";

const rooms = [
  { code: "B02-1104", name: "Lager Dach" },
  { code: "B02-104", name: "Zimmer 3. Klasse", aliases: ["3. Klasse"] },
  { code: "B04-H2", name: "Halle 2", aliases: ["Turnhalle 2"] },
  { code: "B01", name: "Altes Schulhaus", aliases: ["Altbau"] },
  { code: "B03-K1", name: "Schulküche", aliases: ["Küche"] },
];

describe("Ortssuche", () => {
  it("setzt die exakte Nummer vor ähnliche Nummern", () => {
    expect(rankBy("104", rooms, (r) => r)[0]!.code).toBe("B02-104");
  });
  it("findet Rufnamen und Namen ohne Akzente", () => {
    expect(rankBy("altbau", rooms, (r) => r)[0]!.code).toBe("B01");
    expect(rankBy("kuche", rooms, (r) => r)[0]!.code).toBe("B03-K1");
  });
  it("kombiniert Wörter: alle müssen passen", () => {
    expect(rankBy("zimmer 104", rooms, (r) => r).map((r) => r.code)).toEqual(["B02-104"]);
    expect(rankBy("zimmer 999", rooms, (r) => r)).toEqual([]);
  });
  it("Rufname als ganze Eingabe gewinnt", () => {
    expect(searchScore("turnhalle 2", rooms[2]!)).toBeGreaterThan(searchScore("turnhalle 2", { code: "B04", name: "Dreifachturnhalle 2" }));
  });
  it("bereinigt Rufnamen", () => {
    expect(cleanAliases([" LZ ", "lz", "Halle 2", ""], { name: "Halle 2", code: "B04-H2" })).toEqual({ ok: true, value: ["LZ"] });
    expect(cleanAliases(["x".repeat(40)], { name: "a", code: "b" }).ok).toBe(false);
  });
});
