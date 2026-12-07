"use client";
import { useMemo, useState } from "react";
import {
  controlTemplates, minutesLabel, scheduleDays, scheduleLabel,
  type Asset, type ControlItem, type ControlKind, type ControlPlan, type ControlPlanDraft, type Location, type Member, type Schedule,
} from "@a-real/domain";
import Link from "next/link";
import { LocationPicker } from "@/components/location-select";
import { kindIcon } from "@/components/controls";
import { Button, cx, Field, Icon, inputCls, Notice } from "@/components/ui";
import { CheckBox, DateBox, SelectBox, TimeBox } from "@/components/fields";

export const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const UNITS: [Schedule["unit"], string, string][] = [["day", "Tag", "Tage"], ["week", "Woche", "Wochen"], ["month", "Monat", "Monate"], ["year", "Jahr", "Jahre"]];
const MINUTES = [15, 30, 60, 90, 120, 240];

/** Häufige Arbeiten als Startpunkt: Name, Rhythmus, Saison, Aufwand. Alles änderbar. */
const WORK: { name: string; schedule: Schedule; minutes: number }[] = [
  { name: "Rasen mähen", schedule: { unit: "week", every: 1, seasonFrom: 4, seasonTo: 10 }, minutes: 90 },
  { name: "Abfall bereitstellen", schedule: { unit: "week", every: 1 }, minutes: 20 },
  { name: "Laub wischen", schedule: { unit: "week", every: 1, seasonFrom: 10, seasonTo: 11 }, minutes: 60 },
  { name: "Hecken schneiden", schedule: { unit: "month", every: 6, seasonFrom: 5, seasonTo: 9 }, minutes: 240 },
  { name: "Dachrinnen reinigen", schedule: { unit: "year", every: 1 }, minutes: 180 },
  { name: "Filter Lüftung wechseln", schedule: { unit: "month", every: 6 }, minutes: 60 },
];

const chip = (on: boolean) => cx("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[13.5px] font-semibold transition-colors duration-[120ms]", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");
let seq = 0;
const newId = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`;
const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const tomorrow7 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(7, 0, 0, 0); return d; };

/**
 * Wiederkehrende Arbeit erfassen oder ändern (ADR 0026): was, wo, wie oft, in welcher Saison, mit welchem Einsatz,
 * optional mit Checkliste. Ohne Checkliste ist es eine Arbeit, mit Checkliste eine Kontrolle.
 */
export function RecurringForm({ plan, locations, assets, members, onSave, onCancel, saveLabel, template, locationId: startAt }: {
  plan?: ControlPlan; locations: Location[]; assets: Asset[]; members: Member[];
  /** Schlüssel einer Vorlage, mit der das Formular vorgefüllt startet (aus «Pflichten»). */
  template?: string | null; /** Ort, der schon feststeht. */ locationId?: string | null;
  onSave(draft: ControlPlanDraft): Promise<string | null>; onCancel(): void; saveLabel: string;
}) {
  const first = plan ? new Date(plan.nextDueAt) : tomorrow7();
  const tpl = !plan && template ? controlTemplates.find((t) => t.key === template) : undefined;
  const rhythm = (t: (typeof controlTemplates)[number]): [Schedule["unit"], number] => {
    if (t.schedule) return [t.schedule.unit, t.schedule.every];
    const d = t.intervalDays;
    return d >= 365 ? ["year", 1] : d >= 28 ? ["month", Math.max(1, Math.round(d / 30))] : d % 7 === 0 ? ["week", d / 7] : ["day", d];
  };
  const [name, setName] = useState(plan?.name ?? tpl?.name ?? "");
  const [kind, setKind] = useState<ControlKind>(plan?.kind ?? tpl?.kind ?? "work");
  const [locationId, setLocationId] = useState(plan?.locationId ?? startAt ?? "");
  const [assetId, setAssetId] = useState(plan?.assetId ?? "");
  const [every, setEvery] = useState(plan?.schedule?.every ?? (plan ? Math.max(1, plan.intervalDays) : tpl ? rhythm(tpl)[1] : 1));
  const [unit, setUnit] = useState<Schedule["unit"]>(plan?.schedule?.unit ?? (plan ? "day" : tpl ? rhythm(tpl)[0] : "week"));
  const [workdays, setWorkdays] = useState(plan ? !!plan.schedule?.workdays : !!tpl && tpl.intervalDays === 1 && tpl.kind !== "winter");
  const [season, setSeason] = useState<[number, number] | null>(plan?.schedule?.seasonFrom && plan.schedule.seasonTo ? [plan.schedule.seasonFrom, plan.schedule.seasonTo] : null);
  const [date, setDate] = useState(localDate(first));
  const [time, setTime] = useState(localTime(first));
  const [minutes, setMinutes] = useState(plan?.estimateMinutes ? String(plan.estimateMinutes) : tpl?.minutes ? String(tpl.minutes) : "");
  const [ownerId, setOwnerId] = useState(plan?.ownerId ?? "");
  const [checklist, setChecklist] = useState((plan?.items.length ?? 0) > 0 || !!tpl);
  const [items, setItems] = useState<ControlItem[]>(() => plan?.items ?? tpl?.items.map((it) => ({ ...it, id: newId() })) ?? []);
  const [extra, setExtra] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const due = new Date(`${date}T${time || "07:00"}`);
  const schedule: Schedule = { unit, every, monthDay: unit === "month" || unit === "year" ? due.getDate() : null, seasonFrom: season?.[0] ?? null, seasonTo: season?.[1] ?? null, workdays: unit === "day" && workdays ? true : null };
  const mins = minutes.trim() ? Math.round(Number(minutes.replace(",", "."))) : null;
  const problems = {
    name: name.trim().length < 3 ? "Kurz sagen, was zu tun ist, z. B. Rasen mähen." : null,
    location: !locationId ? "Ort wählen, z. B. Aussenbereich." : null,
    date: Number.isNaN(due.getTime()) ? "Datum wählen." : null,
    minutes: mins !== null && (!Number.isFinite(mins) || mins < 1 || mins > 10_000) ? "Minuten als Zahl, z. B. 90." : null,
    items: checklist && items.length === 0 ? "Mindestens ein Punkt, oder Checkliste ausschalten." : null,
  };
  const here = useMemo(() => {
    if (!locationId) return [];
    const ids = new Set([locationId]);
    let grew = true;
    while (grew) { grew = false; for (const l of locations) if (l.parentId && ids.has(l.parentId) && !ids.has(l.id)) { ids.add(l.id); grew = true; } }
    return assets.filter((a) => ids.has(a.locationId) && a.lifecycle !== "retired");
  }, [assets, locations, locationId]);
  const usesTemplate = (t: (typeof controlTemplates)[number]) => {
    setName(t.name); setKind(t.kind); setChecklist(true); setItems(t.items.map((it) => ({ ...it, id: newId() })));
    const [u, e] = rhythm(t);
    setUnit(u); setEvery(e); if (t.minutes) setMinutes(String(t.minutes));
    setSeason(t.kind === "winter" ? [11, 3] : null); setWorkdays(t.kind === "rounds" || t.kind === "cleaning");
  };
  const usesWork = (w: (typeof WORK)[number]) => {
    setName(w.name); setKind("work"); setChecklist(false); setItems([]); setUnit(w.schedule.unit); setEvery(w.schedule.every);
    setSeason(w.schedule.seasonFrom && w.schedule.seasonTo ? [w.schedule.seasonFrom, w.schedule.seasonTo] : null); setMinutes(String(w.minutes));
  };
  const addItem = () => { if (extra.trim().length < 3) return; setItems((x) => [...x, { id: newId(), text: extra.trim() }]); setExtra(""); };

  const submit = async () => {
    setTried(true); setError(null);
    if (Object.values(problems).some(Boolean)) return;
    setBusy(true);
    const withList = checklist && items.length > 0;
    const err = await onSave({
      name: name.trim(), kind: withList ? (kind === "work" ? "safety" : kind) : "work", locationId, intervalDays: scheduleDays(schedule),
      items: withList ? items : [], firstDueAt: due.toISOString(), schedule, estimateMinutes: mins, ownerId: ownerId || null, assetId: assetId || null,
    });
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <form className="max-w-2xl" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {error && <Notice tone="danger">{error}</Notice>}

      {!plan && (
        <fieldset className="mb-6">
          <legend className="mb-2 text-[13.5px] font-medium">Häufig</legend>
          <div className="flex flex-wrap gap-1.5">
            {WORK.map((w) => <button key={w.name} type="button" aria-pressed={name === w.name} className={chip(name === w.name)} onClick={() => usesWork(w)}>{w.name}</button>)}
          </div>
          <p className="mb-2 mt-4 text-[13.5px] font-medium">Kontrolle mit Checkliste</p>
          <div className="flex flex-wrap gap-1.5">
            {controlTemplates.filter((t) => !t.duty || t.key === tpl?.key).map((t) => (
              <button key={t.key} type="button" aria-pressed={name === t.name} className={chip(name === t.name)} onClick={() => usesTemplate(t)}>
                <Icon name={kindIcon[t.kind]} size={16} />{t.name}
              </button>
            ))}
          </div>
          <p className="mt-3 text-[13.5px] text-muted">Spielplatz, Brandschutz, Wasser, Sporthalle: <Link href="/wiederkehrend?v=pflichten" className="font-semibold text-ink underline underline-offset-4">Vorlagen für Prüfpflichten</Link></p>
          {tpl?.duty && <Notice>Vorschlag nach {tpl.duty.basis}. Rhythmus und Punkte an eure Anlage anpassen; massgebend bleiben Norm, Hersteller und Fachstelle.</Notice>}
        </fieldset>
      )}

      <Field label="Was ist zu tun?" error={tried ? problems.name : null}>
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Wartung Spielplatz" />
      </Field>

      <LocationPicker locations={locations} value={locationId} onChange={(id) => { setLocationId(id); setAssetId(""); }} label="Wo?" error={tried ? problems.location : null} />
      {here.length > 0 && (
        <SelectBox label="Objekt" hint="Optional. Die Arbeit erscheint dann auch beim Objekt." value={assetId} onChange={setAssetId}
          options={[{ id: "", label: "Kein bestimmtes Objekt" }, ...here.map((a) => ({ id: a.id, label: a.name, hint: a.assetTag }))]} />
      )}

      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[13.5px] font-medium">Wie oft?</legend>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14.5px]">alle</span>
          <span className="inline-flex items-center rounded-full border border-control bg-surface">
            <button type="button" aria-label="weniger" onClick={() => setEvery(Math.max(1, every - 1))} className="grid h-11 w-11 place-items-center rounded-full text-[18px] hover:bg-selected">−</button>
            <input inputMode="numeric" aria-label="Anzahl" value={every} onChange={(e) => setEvery(Math.min(52, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)))}
              className="tnum w-10 bg-transparent text-center text-[16px] font-semibold outline-none" />
            <button type="button" aria-label="mehr" onClick={() => setEvery(Math.min(52, every + 1))} className="grid h-11 w-11 place-items-center rounded-full text-[18px] hover:bg-selected">+</button>
          </span>
          <span role="radiogroup" aria-label="Einheit" className="inline-flex rounded-full border border-control bg-surface p-0.5">
            {UNITS.map(([u, one, many]) => (
              <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => setUnit(u)}
                className={cx("min-h-10 rounded-full px-3.5 text-[13.5px] font-semibold", unit === u ? "bg-primary text-on-primary" : "text-muted hover:text-ink")}>{every === 1 ? one : many}</button>
            ))}
          </span>
        </div>
        {unit === "day" && (
          <CheckBox className="mt-3" checked={workdays} onChange={setWorkdays}>Nur Montag bis Freitag</CheckBox>
        )}
        <CheckBox className="mt-1" checked={!!season} onChange={(on) => setSeason(on ? [4, 10] : null)}>Nur in einer Saison</CheckBox>
        {season && (
          <div className="mt-1 flex flex-wrap items-center gap-2 pl-8 text-[14.5px]">
            von
            <SelectBox compact ariaLabel="Saison von" value={String(season[0])} onChange={(v) => setSeason([Number(v), season[1]])} options={MONTHS.map((m, i) => ({ id: String(i + 1), label: m }))} />
            bis
            <SelectBox compact ariaLabel="Saison bis" value={String(season[1])} onChange={(v) => setSeason([season[0], Number(v)])} options={MONTHS.map((m, i) => ({ id: String(i + 1), label: m }))} />
          </div>
        )}
      </fieldset>

      <div className="grid gap-x-4 sm:grid-cols-2">
        <DateBox label={plan ? "Nächstes Mal" : "Erstes Mal"} error={tried ? problems.date : null} value={date} onChange={setDate} />
        <TimeBox label="Uhrzeit" value={time} onChange={setTime} />
      </div>
      <p className="-mt-3 mb-5 rounded-md bg-surface px-3 py-2.5 text-[13.5px]">
        <Icon name="repeat" size={16} className="mr-1.5 inline align-[-3px] text-muted" />
        {scheduleLabel(schedule)[0]!.toUpperCase() + scheduleLabel(schedule).slice(1)}
        {!problems.date && <>, {unit === "week" ? `am ${due.toLocaleDateString("de-CH", { weekday: "long" })}` : unit === "day" ? "jeweils" : unit === "month" || unit === "year" ? `am ${due.getDate()}.${unit === "year" ? ` ${MONTHS[due.getMonth()]}` : ""}` : ""} um {time || "07:00"}</>}
      </p>

      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[13.5px] font-medium">Einsatz</legend>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="Aufwand pro Mal" hint={mins && !problems.minutes ? minutesLabel(mins) : "In Minuten, für den Jahresplan."} error={tried ? problems.minutes : null}>
            <input inputMode="numeric" className={cx(inputCls, "tnum")} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="z. B. 90" />
          </Field>
          <SelectBox label="Wer?" value={ownerId} onChange={setOwnerId} options={[{ id: "", label: "Team (wer gerade da ist)" }, ...members.map((m) => ({ id: m.id, label: m.displayName }))]} />
        </div>
        <div className="-mt-2 flex flex-wrap gap-1.5">
          {MINUTES.map((m) => <button key={m} type="button" aria-pressed={mins === m} className={cx(chip(mins === m), "min-h-9 px-3")} onClick={() => setMinutes(String(m))}>{minutesLabel(m)}</button>)}
        </div>
      </fieldset>

      <fieldset className="mb-6">
        <CheckBox className="font-medium" checked={checklist} onChange={setChecklist}>Mit Checkliste <span className="font-normal text-muted">· Punkte abhaken, Mängel werden Aufträge</span></CheckBox>
        {checklist && (
          <ul className="mt-2 overflow-hidden rounded-lg bg-surface">
            {items.map((it, n) => (
              <li key={it.id} className="flex items-center gap-2 border-t border-line px-3 py-2 first:border-t-0">
                <span className="w-6 shrink-0 text-center font-mono text-[12.5px] text-muted">{n + 1}</span>
                <input className="min-h-11 min-w-0 flex-1 bg-transparent text-[14.5px] outline-none focus-visible:underline" value={it.text} aria-label={`Punkt ${n + 1}`}
                  onChange={(e) => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, text: e.target.value } : y)))} />
                <button type="button" aria-pressed={it.type === "number"} title="Zahl erfassen (Zählerstand, Menge) statt OK / Mangel"
                  onClick={() => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, type: y.type === "number" ? "check" : "number" } : y)))}
                  className={cx("inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold", it.type === "number" ? "bg-selected text-ink" : "text-muted hover:bg-selected")}>
                  <span className="font-mono">123</span><span className="hidden sm:inline">{it.type === "number" && it.unit ? it.unit : "Zahl"}</span>
                </button>
                <button type="button" aria-pressed={!!it.critical} title="Sicherheitsrelevant: Mangel wird ein kritischer Auftrag"
                  onClick={() => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, critical: !y.critical } : y)))}
                  className={cx("inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold", it.critical ? "bg-danger/10 text-danger" : "text-muted hover:bg-selected")}>
                  <Icon name="alert" size={16} /><span className="hidden sm:inline">{it.critical ? "kritisch" : "normal"}</span>
                </button>
                <button type="button" aria-label={`Punkt ${n + 1} entfernen`} onClick={() => setItems((x) => x.filter((y) => y.id !== it.id))}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={20} /></button>
              </li>
            ))}
            <li className="flex items-center gap-2 border-t border-line px-3 py-2 first:border-t-0">
              <Icon name="plus" size={20} className="ml-0.5 text-muted" />
              <input className="min-h-11 min-w-0 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-muted" value={extra} placeholder="Punkt ergänzen"
                onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addItem(); } }} />
              <Button variant="quiet" onClick={addItem} disabled={extra.trim().length < 3} className="min-h-11 text-[13.5px]">Hinzufügen</Button>
            </li>
          </ul>
        )}
        {tried && problems.items && <p role="alert" className="mt-1.5 text-[13.5px] font-medium text-danger">{problems.items}</p>}
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" type="submit" disabled={busy} className="w-full sm:w-auto">{busy ? "Speichert …" : saveLabel}</Button>
        <Button variant="quiet" onClick={onCancel} className="w-full sm:w-auto">Abbrechen</Button>
      </div>
    </form>
  );
}
