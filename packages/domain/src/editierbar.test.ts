import { describe, expect, it } from "vitest";
import { Asset, AssetPatch, OrderPatch, WorkOrder } from "./schemas";

/**
 * Jedes gespeicherte Feld lässt sich ändern oder hat einen genannten Grund, warum nicht (ADR 0041).
 * Kommt ein Feld dazu, schlägt dieser Test an, bis es im Formular steht oder hier begründet ist.
 */
const BASE = ["id", "orgId", "createdAt", "updatedAt", "createdBy", "version"];
const check = (all: string[], editable: string[], other: Record<string, string>) =>
  all.filter((k) => !BASE.includes(k) && !editable.includes(k) && !(k in other));

describe("Felder sind editierbar", () => {
  it("Objekt", () => {
    expect(check(Object.keys(Asset.shape), Object.keys(AssetPatch.shape), {
      assetTag: "steht auf dem Etikett", qrToken: "steht auf dem Etikett", condition: "eigene Beurteilung", assessedAt: "folgt der Beurteilung", lifecycle: "Ausmustern ist ein eigener Schritt",
    })).toEqual([]);
  });
  it("Auftrag", () => {
    expect(check(Object.keys(WorkOrder.shape), Object.keys(OrderPatch.shape), {
      sourceIssueId: "Herkunft", assetId: "Herkunft", status: "Ablauf", ownerId: "Zuweisen", blockedReason: "Ablauf", completionSummary: "Ablauf", evidencePhotoIds: "Ablauf",
      reviewedById: "Ablauf", cancelReason: "Ablauf", repeat: "eigener Schalter", repeatOf: "Reihe", waitContactId: "Ablauf", waitUntil: "Ablauf",
    })).toEqual([]);
  });
});
