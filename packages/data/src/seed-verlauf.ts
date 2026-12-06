import { EXTERNAL_MEMBER_ID, occurrences, planAnchor, type ControlPlan, type ControlResult, type ControlRun, type Issue, type IssueKind, type OrderEvent, type Priority, type StockItem, type StockMovement, type TaskStatus, type WorkOrder } from "@a-real/domain";
import { DEMO_ORG_ID } from "./seed";

/**
 * Version 1.19: ein halbes Jahr Betrieb in der Demo (alles FIKTIV), damit Bericht, Monatsrapport, Takt und «Erledigt»
 * nicht leer wirken. Erzeugt mit festem Zufall relativ zur Einrichtung: dieselbe Geschichte auf jedem Gerät.
 * Wiederkehrende Arbeit folgt ihrem Rhythmus (Soll), gemacht wird fast alles (Ist), mit Abweichungen in Ferien und bei Krankheit.
 */
export const VERLAUF_DAYS = 183;

const base = { orgId: DEMO_ORG_ID, version: 0 };

/** Fester Zufall (mulberry32): jede Demo erzählt dieselbe Geschichte. */
function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), pick: <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!, chance: (p: number) => next() < p };
}

/** Schulferien (fiktiv, angelehnt an den Thurgau): Sommer fünf Wochen, Herbst zwei Wochen. */
function holiday(d: Date): boolean {
  const m = d.getMonth() + 1, day = d.getDate();
  return (m === 7 && day >= 4) || (m === 8 && day <= 9) || (m === 10 && day >= 3 && day <= 18);
}
const weekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

type Job = { title: string; at: string; asset?: string; who?: string; prio?: Priority; firm?: boolean; summary: string };
/** Was in einer Schulanlage über ein halbes Jahr anfällt. */
const JOBS: Job[] = [
  { title: "Leuchtmittel Gang ersetzen", at: "b02", summary: "Zwei Röhren ersetzt." },
  { title: "Türschliesser nachstellen", at: "b01", summary: "Schliessgeschwindigkeit eingestellt." },
  { title: "Storen Zimmer 104 einstellen", at: "b02-104", summary: "Endlagen neu eingestellt." },
  { title: "Wasserhahn tropft", at: "b01-werk", summary: "Dichtung ersetzt." },
  { title: "Abfluss Schulküche langsam", at: "b03-kueche", asset: "a4", summary: "Siphon gereinigt." },
  { title: "Sprossenwand lose Sprosse", at: "b04-h2", asset: "a2", who: "m-care2", summary: "Sprosse neu verschraubt, geprüft." },
  { title: "Kreidetafel festschrauben", at: "b02-104", summary: "Wandhalterung nachgezogen." },
  { title: "WC-Spülung läuft nach", at: "b04-g2", summary: "Schwimmer eingestellt." },
  { title: "Graffiti an der Hallenwand", at: "b04", who: "m-care2", summary: "Mit Spezialreiniger entfernt." },
  { title: "Zaun beim Spielplatz flicken", at: "z04", summary: "Zwei Felder neu befestigt." },
  { title: "Velounterstand: Dachrinne reinigen", at: "z06", summary: "Laub entfernt, Ablauf frei." },
  { title: "Fenstergriff ersetzen", at: "b01-bib", summary: "Griff ersetzt." },
  { title: "Beamer zeigt kein Bild", at: "b02-104", asset: "a5", firm: true, summary: "Lampe durch Elektro Muster ersetzt." },
  { title: "Heizkörper wird nicht warm", at: "b03", firm: true, summary: "Entlüftet, Ventil durch Haustechnik ersetzt." },
  { title: "Hobelbank Schraubstock klemmt", at: "b01-werk", asset: "a3", summary: "Gereinigt und geölt." },
  { title: "Sandkasten auffüllen", at: "z04", summary: "1,5 m³ Spielsand eingebracht." },
  { title: "Basketballkorb Netz ersetzen", at: "z03", summary: "Neues Netz montiert." },
  { title: "Garderobe: Bankbrett lose", at: "b04-g2", summary: "Brett neu verschraubt." },
  { title: "Steckdose ohne Strom", at: "b01-bib", firm: true, prio: "high", summary: "FI ausgelöst, Gerät defekt, durch Elektro Muster geprüft." },
  { title: "Wespennest am Vordach", at: "b03", prio: "high", summary: "Durch Schädlingsbekämpfung entfernt." },
  { title: "Glasscherben auf dem Pausenplatz", at: "z02", prio: "critical", summary: "Aufgewischt, Fläche abgesucht." },
  { title: "Notausgang blockiert", at: "b04", prio: "critical", who: "m-care2", summary: "Material weggeräumt, Lehrpersonen informiert." },
  { title: "Bodenplatte Pausenplatz wackelt", at: "z02", prio: "high", summary: "Unterbau ergänzt, Platte neu verlegt." },
  { title: "Parkplatz-Markierung erneuern", at: "z06", summary: "Zwei Felder nachgezeichnet." },
  { title: "Hecke zurückschneiden", at: "z01", summary: "Hecke entlang Strasse geschnitten." },
  { title: "Bibliothek: Regal sichern", at: "b01-bib", summary: "Regal an der Wand verankert." },
  { title: "Schmierereien WC Knaben", at: "b02", who: "m-clean", summary: "Entfernt." },
  { title: "Küche: Dunstabzug Filter wechseln", at: "b03-kueche", summary: "Filter ersetzt." },
  { title: "Sprungkasten Polster eingerissen", at: "b04-gr", asset: "a1", summary: "Polster geklebt, Ersatz angefragt." },
  { title: "Lampe Eingang flackert", at: "b03", summary: "Vorschaltgerät ersetzt." },
];
/** Grosse Arbeiten in den Sommerferien. */
const SUMMER: Job[] = [
  { title: "Böden Altbau grundreinigen und einpflegen", at: "b01", who: "m-clean", summary: "Alle Zimmer grundgereinigt, zweimal eingepflegt." },
  { title: "Böden Neubau grundreinigen", at: "b02", who: "m-clean", summary: "Erledigt, Mobiliar zurückgestellt." },
  { title: "Turnhalle: Hallenboden reinigen", at: "b04", who: "m-care2", summary: "Maschinell gereinigt." },
  { title: "Fenster aussen reinigen", at: "b02", firm: true, summary: "Durch Reinigungsfirma, Kontrolle ok." },
  { title: "Schulzimmer streichen (Zi. 104)", at: "b02-104", summary: "Wände gestrichen, Möbel zurück." },
  { title: "Turngeräte Jahresprüfung begleiten", at: "b04-gr", firm: true, summary: "Sportgeräte Demo AG: zwei Mängel behoben." },
];
/** Wer meldet und was. */
const ISSUES: { text: string; at: string; kind: IssueKind; hazard?: boolean }[] = [
  { text: "Licht im Gang flackert", at: "b02", kind: "defect" },
  { text: "Abfalleimer beim Eingang voll", at: "z02", kind: "dirty" },
  { text: "Seifenspender leer im WC", at: "b04-g2", kind: "missing" },
  { text: "Fenster schliesst nicht richtig", at: "b01-bib", kind: "defect" },
  { text: "Verschmutzung Treppe nach Regen", at: "b02", kind: "dirty" },
  { text: "Schaukelsitz eingerissen", at: "z04", kind: "defect" },
  { text: "Kabel hängt aus der Decke", at: "b01-werk", kind: "hazard", hazard: true },
  { text: "Eisglätte beim Haupteingang", at: "z01", kind: "hazard", hazard: true },
  { text: "Papierhandtücher fehlen", at: "b03", kind: "missing" },
  { text: "Hundekot auf der Wiese", at: "z01", kind: "dirty" },
];
const EXTERNAL = ["Lehrerin 3b", "Hr. Frei, Elternrat", "STV Roggwil", "Schulleitung", "Mittagstisch"];
const STAFF = ["m-care", "m-care", "m-care2"] as const;
/** Kurze Notizen zu Mängeln aus wiederkehrender Arbeit. */
const DEFECT: Record<string, string> = {
  "k-spiel": "Schaukelkette verschlissen", "k-flucht": "Notausgang Halle mit Matten verstellt", "k-oeffnung": "Wasser am Boden im Keller",
  "k-schliessung": "Oberlicht Zimmer 104 lässt sich nicht schliessen", "k-feuer": "Plombe fehlt am Löscher OG", "w-spielplatz-wartung": "Holzpfosten morsch",
};

export interface Verlauf { orders: WorkOrder[]; events: OrderEvent[]; issues: Issue[]; runs: ControlRun[]; movements: StockMovement[]; planStart: string }

export function demoVerlauf(now: Date, plans: ControlPlan[], stock: StockItem[]): Verlauf {
  const r = rng(20261206);
  const start = new Date(now); start.setDate(start.getDate() - VERLAUF_DAYS); start.setHours(0, 0, 0, 0);
  const at = (d: Date, h: number, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x.toISOString(); };
  const addDays = (iso: string, n: number, h?: number) => { const x = new Date(iso); x.setDate(x.getDate() + n); if (h !== undefined) x.setHours(h, r.int(0, 50), 0, 0); return x; };
  const orders: WorkOrder[] = [], events: OrderEvent[] = [], issues: Issue[] = [], runs: ControlRun[] = [], movements: StockMovement[] = [];
  let n = 0;
  const ev = (o: WorkOrder, action: string, from: TaskStatus | null, to: TaskStatus, actor: string, when: string, note: string | null = null) =>
    events.push({ ...base, id: `v-e${++n}`, createdAt: when, updatedAt: when, orderId: o.id, action, fromStatus: from, toStatus: to, actorId: actor, note });

  /** Ein Auftrag von der Erfassung bis zum Abschluss, mit Verlauf. Nie in die letzten zwei Tage. */
  const job = (j: Job, created: Date, issueId: string | null = null, prioOverride?: Priority): WorkOrder | null => {
    const prio = prioOverride ?? j.prio ?? (r.chance(0.12) ? "high" : "normal");
    const owner = j.who ?? r.pick(STAFF);
    const createdAt = created.toISOString();
    const urgent = prio === "critical" || prio === "high";
    const due = urgent ? addDays(createdAt, prio === "critical" ? 0 : 1, 16) : addDays(createdAt, r.int(3, 10), 16);
    const lag = prio === "critical" ? 0 : urgent ? r.int(0, 1) : j.firm ? r.int(4, 12) : r.int(0, 5);
    const doneAt = addDays(createdAt, lag, r.int(8, 16));
    if (prio === "critical") doneAt.setTime(created.getTime() + r.int(25, 110) * 60_000);
    // Ein paar sind knapp zu spät, wie im Alltag
    const late = !urgent && r.chance(0.1);
    if (late) doneAt.setTime(due.getTime() + r.int(1, 3) * 86_400_000);
    if (weekend(doneAt)) doneAt.setDate(doneAt.getDate() + (doneAt.getDay() === 6 ? 2 : 1));
    const limit = new Date(now); limit.setDate(limit.getDate() - 2); limit.setHours(0, 0, 0, 0);
    const assigned = new Date(created.getTime() + r.int(5, 40) * 60_000);
    // Schritte immer in der richtigen Reihenfolge: Abschluss frühestens eine halbe Stunde nach der Übernahme
    if (doneAt.getTime() < assigned.getTime() + 30 * 60_000) doneAt.setTime(assigned.getTime() + r.int(30, 120) * 60_000);
    if (doneAt >= limit) return null;
    const review = prio === "critical" || r.chance(0.15);
    const o: WorkOrder = {
      ...base, id: `v-w${++n}`, createdAt, updatedAt: doneAt.toISOString(), version: review ? 5 : 4, sourceIssueId: issueId, locationId: j.at, assetId: j.asset ?? null,
      title: j.title, priority: prio, status: "completed", ownerId: owner, dueAt: due.toISOString(), blockedReason: null, completionSummary: j.summary,
      evidencePhotoIds: [], reviewedById: review ? "m-lead" : null, cancelReason: null, repeat: null, waitContactId: null, waitUntil: null,
    };
    ev(o, "created", null, "open", issueId ? "m-lead" : r.pick(["m-lead", "m-lead", owner]), createdAt, issueId ? "Aus Meldung" : null);
    ev(o, "assign", "open", "assigned", owner === "m-clean" ? "m-lead" : owner, assigned.toISOString());
    const started = new Date(Math.max(assigned.getTime() + 60_000, doneAt.getTime() - r.int(20, 180) * 60_000));
    ev(o, "start", "assigned", "inProgress", owner, started.toISOString());
    if (j.firm && lag > 2) {
      const b = new Date(started.getTime() + 30 * 60_000);
      ev(o, "block", "inProgress", "blocked", owner, b.toISOString(), "Wartet auf Firma");
      ev(o, "unblock", "blocked", "inProgress", owner, new Date(doneAt.getTime() - 40 * 60_000).toISOString());
    }
    if (review) {
      ev(o, "submit", "inProgress", "review", owner, doneAt.toISOString(), j.summary);
      ev(o, "approve", "review", "completed", "m-lead", new Date(doneAt.getTime() + r.int(30, 600) * 60_000).toISOString());
      o.updatedAt = events.at(-1)!.createdAt;
    } else ev(o, "complete", "inProgress", "completed", owner, doneAt.toISOString(), j.summary);
    orders.push(o);
    return o;
  };

  // Tag für Tag: Meldungen und Aufträge. Werktags mehr, in den Ferien grosse Arbeiten statt Kleinkram.
  let summer = 0;
  for (let d = new Date(start); ; d.setDate(d.getDate() + 1)) {
    const day = new Date(d);
    const left = (now.getTime() - day.getTime()) / 86_400_000;
    if (left < 3) break;
    if (weekend(day)) continue;
    if (holiday(day)) {
      if (summer < SUMMER.length && day.getMonth() === 6 && r.chance(0.3)) job(SUMMER[summer++]!, new Date(at(day, 7, 30)));
      continue;
    }
    // Meldungen: rund jeden zweiten Schultag eine
    if (r.chance(0.45)) {
      let it = r.pick(ISSUES);
      if (it.hazard && r.chance(0.7)) it = r.pick(ISSUES.filter((x) => !x.hazard));
      if (it.text.startsWith("Eisglätte") && !(day.getMonth() >= 10 || day.getMonth() <= 2)) continue;
      const external = r.chance(0.2);
      const when = new Date(at(day, r.int(7, 15), r.int(0, 59)));
      const id = `v-i${++n}`;
      const issue: Issue = {
        ...base, id, createdAt: when.toISOString(), updatedAt: when.toISOString(), locationId: it.at, assetId: null,
        reporterId: external ? EXTERNAL_MEMBER_ID : r.pick(["m-clean", "m-clean", "m-care", "m-care2"]), description: it.text,
        hazard: !!it.hazard, kind: it.kind, status: "resolved", photoIds: [], relatedOrderId: null, dismissReason: null,
        reporterContact: external ? r.pick(EXTERNAL) : null, statusToken: null,
      };
      // Kleinigkeiten erledigt die Reinigung ohne Auftrag; der Rest wird ein Auftrag
      if ((it.kind === "dirty" || it.kind === "missing") && r.chance(0.5)) { issue.status = "dismissed"; issue.dismissReason = "Direkt erledigt"; }
      else {
        const o = job({ title: it.text, at: it.at, summary: it.hazard ? "Gesichert und behoben." : "Behoben." }, new Date(when.getTime() + r.int(10, 120) * 60_000), id, it.hazard ? "critical" : undefined);
        if (!o) continue;
        issue.relatedOrderId = o.id;
      }
      issues.push(issue);
    }
    // Aufträge der Hauswartung: zwei bis drei pro Woche
    if (r.chance(0.5)) job(r.pick(JOBS), new Date(at(day, r.int(7, 14), r.int(0, 59))));
  }

  // Wiederkehrende Arbeit: dem Rhythmus nach (Soll), gemacht fast immer (Ist).
  const planStart = at(start, 0);
  const yesterday = new Date(now); yesterday.setDate(yesterday.getDate() - 1); yesterday.setHours(0, 0, 0, 0);
  const meter = { strom: 184_200, wasser: 5_120, gas: 40_210 };
  const sick = (d: Date) => { const k = Math.floor((d.getTime() - start.getTime()) / 86_400_000); return k >= 61 && k <= 64; }; // Ein Hauswart krank, eine Woche Lücken
  for (const p of plans.filter((x) => x.active && x.kind !== "winter")) {
    const anchor = planAnchor({ ...p, createdAt: planStart });
    const until = p.id === "k-oeffnung" || p.id === "k-schliessung" ? new Date(yesterday.getTime() - 1) : now;
    const dues = occurrences({ ...p, nextDueAt: anchor.toISOString(), pausedUntil: null }, start, until);
    for (const due of dues) {
      if (due >= now) continue;
      const rounds = p.kind === "rounds";
      if (!r.chance(rounds ? (holiday(due) ? 0.85 : 0.97) : 0.93) || (sick(due) && r.chance(0.6))) continue;
      const when = new Date(due.getTime() + (rounds ? r.int(-10, 25) : r.int(0, 300)) * 60_000);
      if (when >= now) continue;
      const defect = p.items.length > 0 && p.kind !== "meter" && r.chance(rounds ? 0.015 : 0.06);
      const bad = defect ? r.int(0, p.items.length - 1) : -1;
      const results: ControlResult[] = p.items.map((it, i) => {
        if (p.kind === "meter") {
          const summerLow = holiday(due) ? 0.6 : 1;
          const heat = [0.5, 0.4, 0.3, 0.3, 0.5, 0.9, 1.4, 1.8][Math.max(0, due.getMonth() - 4)] ?? 1;
          if (i === 0) meter.strom += Math.round(r.int(7_400, 9_100) * summerLow);
          if (i === 1) meter.wasser += Math.round(r.int(95, 140) * summerLow);
          if (i === 2) meter.gas += Math.round(r.int(1_300, 1_600) * heat);
          return { itemId: it.id, result: "ok", note: null, photoIds: [], value: [meter.strom, meter.wasser, meter.gas][i] ?? null };
        }
        return { itemId: it.id, result: i === bad ? "defect" : "ok", note: i === bad ? DEFECT[p.id] ?? "Mangel festgestellt" : null, photoIds: [] };
      });
      const defectOrderIds: string[] = [];
      if (defect) {
        const o = job({ title: DEFECT[p.id] ?? `${p.name}: Mangel`, at: p.locationId === "site" ? "b02" : p.locationId, summary: "Behoben." }, new Date(when.getTime() + 5 * 60_000));
        if (o) { defectOrderIds.push(o.id); events.find((e) => e.orderId === o.id && e.action === "created")!.note = `Aus Kontrolle «${p.name}»`; }
      }
      const est = p.estimateMinutes ?? null;
      const minutes = est ? Math.max(5, Math.round(est * (0.75 + r.next() * 0.5) / 5) * 5) : null;
      runs.push({ ...base, id: `v-r${++n}`, createdAt: when.toISOString(), updatedAt: when.toISOString(), planId: p.id, locationId: p.locationId,
        actorId: p.ownerId ?? (p.kind === "rounds" ? r.pick(STAFF) : r.pick(STAFF)), finishedAt: when.toISOString(), results, defectOrderIds, note: null, minutes: r.chance(0.85) ? minutes : null });
    }
  }

  // Winterdienst nach Bedarf: an den Schneetagen der letzten Wochen
  const winter = plans.find((p) => p.kind === "winter" && p.active);
  if (winter) {
    for (const back of [22, 21, 15, 9, 8, 4]) {
      const d = new Date(now); d.setDate(d.getDate() - back);
      const when = new Date(at(d, 6, r.int(0, 40)));
      runs.push({ ...base, id: `v-r${++n}`, createdAt: when.toISOString(), updatedAt: when.toISOString(), planId: winter.id, locationId: winter.locationId, actorId: r.pick(STAFF), finishedAt: when.toISOString(),
        results: winter.items.map((it) => ({ itemId: it.id, result: "ok", note: null, photoIds: [], value: it.type === "number" ? r.int(12, 40) : null })), defectOrderIds: [], note: null, minutes: r.int(35, 60) });
    }
  }

  // Material: wöchentlich entnommen, nachgefüllt, wenn es knapp wird. Endet vor der Zählung bei der Einrichtung.
  const use: Record<string, [number, number, number]> = { "s-wc": [18, 30, 120], "s-led": [0, 2, 20], "s-sack": [1, 2, 10], "s-salz": [0, 0, 0] };
  for (const item of stock) {
    const u = use[item.id]; if (!u) continue;
    let q = u[2];
    const counted = new Date(item.createdAt) < yesterday ? new Date(item.createdAt) : yesterday;
    for (let d = new Date(start); d < counted; d.setDate(d.getDate() + 7)) {
      const take = r.int(u[0], u[1]); if (!take || holiday(d)) continue;
      const when = new Date(at(d, 10));
      const order = orders.find((o) => Math.abs(new Date(o.createdAt).getTime() - when.getTime()) < 4 * 86_400_000 && item.id === "s-led" && o.title.startsWith("Leucht"));
      q -= take;
      movements.push({ ...base, id: `v-m${++n}`, createdAt: when.toISOString(), updatedAt: when.toISOString(), itemId: item.id, reason: "take", delta: -take, quantityAfter: q, orderId: order?.id ?? null, actorId: r.pick(STAFF) });
      if (q <= item.minQuantity) {
        const add = u[2] - q; q += add;
        const t2 = new Date(when.getTime() + 2 * 86_400_000);
        movements.push({ ...base, id: `v-m${++n}`, createdAt: t2.toISOString(), updatedAt: t2.toISOString(), itemId: item.id, reason: "add", delta: add, quantityAfter: q, orderId: null, actorId: "m-lead" });
      }
    }
  }

  return { orders, events, issues, runs, movements, planStart };
}
