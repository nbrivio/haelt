import { z } from "zod";
import { Egid, GeoPoint, GeoSource, type Location } from "./schemas";

/**
 * Onboarding eines Standorts: Adresse, ausgewählte Gebäude, Aussenzonen.
 * Reine Funktionen ohne Netz und Speicher, damit Oberfläche und Server dieselben Regeln prüfen.
 */

const name = z.string().trim().min(1, "Name fehlt").max(80, "Name ist zu lang (höchstens 80 Zeichen)");
const code = z.string().trim().min(1, "Code fehlt").max(16, "Code ist zu lang (höchstens 16 Zeichen)")
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Code: nur Buchstaben, Ziffern, Punkt, Bindestrich");

export const BuildingDraft = z.object({
  /** Stabil während des Onboardings, damit Liste und Karte dasselbe Gebäude meinen. */
  key: z.string().min(1),
  name,
  code,
  egid: Egid.nullable(),
  point: GeoPoint.nullable(),
  addresses: z.array(z.string()),
  geoSource: GeoSource,
});
export type BuildingDraft = z.infer<typeof BuildingDraft>;

export const ZoneDraft = z.object({ key: z.string().min(1), name, code });
export type ZoneDraft = z.infer<typeof ZoneDraft>;

export const SiteDraft = z.object({
  name,
  code,
  address: z.string().trim().nullable(),
  point: GeoPoint.nullable(),
  buildings: z.array(BuildingDraft).max(60, "Höchstens 60 Gebäude pro Areal"),
  zones: z.array(ZoneDraft).max(30, "Höchstens 30 Aussenzonen pro Areal"),
});
export type SiteDraft = z.infer<typeof SiteDraft>;

export interface SiteProblem {
  /** «site», ein Gebäude- oder Zonen-key; damit die Oberfläche die Meldung an die richtige Zeile hängt. */
  target: string;
  field: "name" | "code" | "egid" | "list" | "point";
  message: string;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Prüft einen Standortentwurf gegen sich selbst und gegen bereits vorhandene Standorte des Mandanten. */
export function validateSiteDraft(input: SiteDraft, existing: Location[] = []): { ok: true; value: SiteDraft } | { ok: false; problems: SiteProblem[] } {
  const parsed = SiteDraft.safeParse(input);
  const problems: SiteProblem[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [head, idx, field] = issue.path;
      const list = head === "buildings" ? input.buildings : head === "zones" ? input.zones : null;
      const target = list && typeof idx === "number" ? (list[idx]?.key ?? "site") : "site";
      const f = (list ? field : head) as SiteProblem["field"];
      problems.push({ target, field: ["name", "code", "egid", "point"].includes(f) ? f : "list", message: issue.message });
    }
    return { ok: false, problems };
  }
  const d = parsed.data;
  if (d.buildings.length + d.zones.length === 0) {
    problems.push({ target: "site", field: "list", message: "Mindestens ein Gebäude oder eine Aussenzone wählen" });
  }
  const live = existing.filter((l) => !l.archivedAt);
  const codes = new Map<string, string>(live.map((l) => [norm(l.code), "existing"]));
  const claim = (target: string, c: string) => {
    const k = norm(c);
    if (codes.has(k)) problems.push({ target, field: "code", message: codes.get(k) === "existing" ? `Code ${c} ist bereits vergeben` : `Code ${c} kommt doppelt vor` });
    else codes.set(k, target);
  };
  claim("site", d.code);
  const egids = new Map<string, string>(live.filter((l) => l.egid).map((l) => [l.egid!, l.name]));
  for (const b of d.buildings) {
    claim(b.key, b.code);
    if (b.egid) {
      const owner = egids.get(b.egid);
      if (owner) problems.push({ target: b.key, field: "egid", message: `Gebäude ist bereits erfasst (${owner})` });
      else egids.set(b.egid, b.name);
    }
    if (b.geoSource === "gwr" && !b.egid) problems.push({ target: b.key, field: "egid", message: "Amtliches Gebäude ohne EGID" });
  }
  for (const z of d.zones) claim(z.key, z.code);
  return problems.length ? { ok: false, problems } : { ok: true, value: d };
}

/** Nächster freier Code mit Präfix, z. B. B01, B02 … Vergibt keine Codes, die schon belegt sind. */
export function nextCode(prefix: string, taken: Iterable<string>): string {
  const used = new Set(Array.from(taken, norm));
  for (let i = 1; i < 1000; i++) {
    const c = `${prefix}${String(i).padStart(2, "0")}`;
    if (!used.has(norm(c))) return c;
  }
  return `${prefix}${Date.now() % 100000}`;
}

/** Kürzel für den Standortcode aus einem Ortsnamen: «Roggwil TG» → «ROG». */
export function siteCodeFrom(place: string): string {
  const letters = place.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z]/g, "").toUpperCase();
  return letters.slice(0, 3) || "STO";
}
