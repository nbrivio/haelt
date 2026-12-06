"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { can, fmtNumber, minutesLabel, scheduleLabel, valueHint, type ControlResultValue, type WorkOrder } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, locationCode, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { PhotoField } from "@/components/photo-field";
import { BackLink, Button, Code, cx, Empty, Field, Icon, inputCls, LinkButton, Loading } from "@/components/ui";
import { Erfolg, Reveal, Roll, Tick } from "@/components/motion";

type Result = Exclude<ControlResultValue, "open">;
type Answer = { result: Result; note: string; value?: string };
type Draft = { answers: Record<string, Answer>; note: string; minutes: string };
/** Zahl wie auf dem Zähler: «12'345,6» oder «12345.6». */
const parseNumber = (s: string | undefined): number | null => {
  const t = (s ?? "").replace(/['’\s]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
};
const draftKey = (id: string) => `a-real.checkliste.${id}`;
const empty: Draft = { answers: {}, note: "", minutes: "" };

/**
 * Checkliste ohne Reihenfolge (ADR 0025): alle Punkte als Liste zum Abhaken, in beliebiger Reihenfolge.
 * «Alles in Ordnung» setzt die offenen Punkte auf in Ordnung; nur ein Mangel braucht eine Notiz.
 * Der Zwischenstand bleibt auf dem Gerät. Abschliessen geht jederzeit, offene Punkte werden ausgewiesen.
 */
function Run() {
  const id = useSearchParams().get("id") ?? "";
  const { repo, me, refresh } = useApp();
  const data = useData(async (r) => ({ plan: await r.controlPlan(id), locations: await r.locations(), last: (await r.controlRuns(id))[0] ?? null }), [id]);
  const [draft, setDraft] = useState<Draft>(() => {
    if (typeof window === "undefined") return empty;
    try { return { ...empty, ...(JSON.parse(localStorage.getItem(draftKey(id)) ?? "{}") as Partial<Draft>) }; } catch { return empty; }
  });
  const [photos, setPhotos] = useState<Record<string, File[]>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // «Alles in Ordnung»: die Haken kommen der Reihe nach, von oben nach unten
  const [wave, setWave] = useState(false);
  const [done, setDone] = useState<{ orders: WorkOrder[]; nextDueAt: string; open: number } | null>(null);
  useEffect(() => { if (!done) try { localStorage.setItem(draftKey(id), JSON.stringify(draft)); } catch { /* privat */ } }, [draft, id, done]);

  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
  const { plan, locations, last } = data;
  if (!plan) return <div className="p-4 md:p-8"><Empty title="Checkliste nicht gefunden" action={<BackLink href="/offen">Zu den Aufgaben</BackLink>}>Auf diesem Gerät nicht vorhanden.</Empty></div>;
  if (!can(me.role, "control.run")) return <div className="p-4 md:p-8"><Empty title="Kontrollen führt die Hauswartung durch" action={<LinkButton href="/meldungen/neu" variant="primary">Melden</LinkButton>} /></div>;

  const items = plan.items;
  const answers = draft.answers;
  const lastValue = (itemId: string) => last?.results.find((r) => r.itemId === itemId)?.value ?? null;
  const set = (itemId: string, a: Answer | null) => { setWave(false); setDraft((d) => {
    const next = { ...d.answers };
    if (a) next[itemId] = a; else delete next[itemId];
    return { ...d, answers: next };
  }); };
  const invalid = (x: (typeof items)[number]) => {
    const r = answers[x.id];
    return !!r && ((r.result === "defect" && !r.note.trim()) || (x.type === "number" && r.result === "ok" && parseNumber(r.value) === null));
  };
  const answered = items.filter((x) => answers[x.id] && !invalid(x));
  const open = items.filter((x) => !answers[x.id] || invalid(x));
  const blocking = items.filter(invalid);
  const defects = items.filter((x) => answers[x.id]?.result === "defect");
  const fillable = items.filter((x) => !answers[x.id] && x.type !== "number");
  const minutes = draft.minutes.trim() ? Math.round(Number(draft.minutes.replace(",", "."))) : null;
  const minutesBad = draft.minutes.trim() !== "" && (!Number.isFinite(minutes) || minutes! < 1 || minutes! > 1440);

  const allOk = () => { setWave(true); setDraft((d) => ({ ...d, answers: { ...d.answers, ...Object.fromEntries(fillable.map((x) => [x.id, { result: "ok" as const, note: "" }])) } })); };

  const finish = async () => {
    setBusy(true); setError(null);
    try {
      const results = await Promise.all(items.filter((x) => answers[x.id]).map(async (it) => {
        const a = answers[it.id]!;
        return {
          itemId: it.id, result: a.result, note: a.note.trim() || null, value: it.type === "number" && a.result === "ok" ? parseNumber(a.value) : null,
          photos: a.result === "defect" ? await Promise.all((photos[it.id] ?? []).map((f) => preparePhoto(f))) : [],
        };
      }));
      const res = await repo.completeControl(plan.id, plan.version, results, me, { note: draft.note.trim() || null, minutes });
      if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
      try { localStorage.removeItem(draftKey(id)); } catch { /* privat */ }
      navigator.vibrate?.(30);
      setDone({ orders: res.value.orders, nextDueAt: (await repo.controlPlan(plan.id))?.nextDueAt ?? plan.nextDueAt, open: open.length });
      refresh();
    } catch {
      setError("Foto nicht lesbar. Entfernen oder anderes wählen.");
    } finally { setBusy(false); setConfirmOpen(false); }
  };

  if (done) {
    return (
      <section className="flex min-h-[calc(100dvh-56px)] flex-col bg-stage px-5 pb-12 pt-6 text-stage-text md:min-h-[calc(100dvh-64px)] md:px-10">
        <div className="my-auto max-w-3xl py-10" role="status">
          {/* Der Reihe nach: Zeichen, Ort, Titel, Fakten. Jede Zeile kommt einmal und steht dann still (ADR 0040). */}
          <Erfolg className="mb-7" />
          <p className="ar-in mb-6 flex items-center gap-3 text-[14.5px] text-stage-muted" style={{ animationDelay: "180ms" }}><Code on>{locationCode(plan.locationId, locations)}</Code>{plan.items.length ? "Checkliste" : "Arbeit"}</p>
          <h1 className="ar-in font-display text-[34px] font-normal leading-[1.04] tracking-[-0.03em] md:text-[46px]" style={{ animationDelay: "260ms" }}>Abgeschlossen <span className="font-light italic text-stage-dim">{plan.name}</span></h1>
          <dl className="ar-in mt-6 flex flex-wrap gap-x-10 gap-y-3 text-[14.5px]" style={{ animationDelay: "360ms" }}>
            <div><dt className="text-stage-dim">Nächste</dt><dd className="tnum mt-1 text-[16px]">{fmtDateTime(done.nextDueAt)}</dd></div>
            <div><dt className="text-stage-dim">Mängel</dt><dd className="tnum mt-1 text-[16px]">{done.orders.length || "Keine"}</dd></div>
            {done.open > 0 && <div><dt className="text-stage-dim">Nicht geprüft</dt><dd className="tnum mt-1 text-[16px]">{done.open} {done.open === 1 ? "Punkt" : "Punkte"}</dd></div>}
          </dl>
          {done.orders.length > 0 && (
            <ul className="mt-8 border-b border-stage-line" aria-label="Angelegte Aufträge">
              {done.orders.map((o) => (
                <li key={o.id} className="border-t border-stage-line">
                  <Link href={`/auftraege/detail?id=${o.id}`} className="flex min-h-14 items-center gap-3 py-3 hover:bg-stage-2">
                    {o.priority === "critical" && <Icon name="alert" size={20} className="text-hazard" />}
                    <span className="min-w-0 flex-1 text-[16px]">{o.title}</span>
                    <Icon name="chevron-right" size={20} className="text-stage-dim" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/offen" className="inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-lime px-8 text-[16px] font-semibold text-[#0A2724] hover:bg-lime-hover">Zurück zu den Aufgaben<Icon name="arrow-right" size={20} /></Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="bg-stage px-5 pb-6 pt-3 text-stage-text md:px-10 md:pb-8">
        <div className="mx-auto max-w-3xl">
          <Link href="/offen" className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[14.5px] text-stage-muted hover:text-stage-text">
            <Icon name="arrow-right" size={20} className="rotate-180" />Aufgaben
          </Link>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-stage-muted">
            <Code on>{locationCode(plan.locationId, locations)}</Code>
            <span>{locationPath(plan.locationId, locations)}</span>
            <span>· {scheduleLabel(plan.schedule, plan.intervalDays)}</span>
            {plan.estimateMinutes ? <span>· ≈ {minutesLabel(plan.estimateMinutes)}</span> : null}
          </p>
          <h1 className="mt-3 font-display text-[34px] font-normal leading-[1.04] tracking-[-0.03em] md:text-[44px]">{plan.name}</h1>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex min-w-48 flex-1 items-center gap-3" aria-label={`${answered.length} von ${items.length} Punkten erfasst`}>
              <span className="h-1 flex-1 overflow-hidden rounded-full bg-stage-line">
                <span className="block h-full rounded-full bg-lime transition-[width] duration-[320ms] ease-[var(--ar-easing)]" style={{ width: `${items.length ? (answered.length / items.length) * 100 : 0}%` }} />
              </span>
              <span className="tnum text-[13.5px] text-stage-muted"><Roll value={answered.length} /> / {items.length}</span>
            </div>
            {fillable.length > 0 && (
              <button type="button" onClick={allOk} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-lime px-5 text-[14.5px] font-semibold text-[#0A2724] transition-[background-color,transform] duration-[160ms] hover:bg-lime-hover active:scale-95">
                <Icon name="check" size={20} />Alles in Ordnung{fillable.length < items.length ? ` (${fillable.length} offen)` : ""}
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-3xl px-2 pb-40 pt-4 md:px-8">
        <ol className="border-t border-line">
          {items.map((x, n) => {
            const a = answers[x.id];
            const v = parseNumber(a?.value);
            const prev = lastValue(x.id);
            const warn = x.type === "number" && a?.result === "ok" ? valueHint(x, v, prev, plan.kind) : null;
            return (
              <li key={x.id} className={cx("border-b border-line px-3 py-3.5 transition-colors duration-[200ms]", a?.result === "defect" && "bg-danger/[0.04]")}>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2.5">
                  <span className="tnum w-7 shrink-0 pt-0.5 font-display text-[19px] font-light leading-none text-muted" aria-hidden>{String(n + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-[16px] font-semibold leading-snug">{x.text}</p>
                    {(x.hint || x.critical) && (
                      <p className="mt-0.5 text-[13.5px] text-muted">
                        {x.critical && <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-danger"><Icon name="alert" size={16} />Sicherheit</span>}
                        {x.hint}
                      </p>
                    )}
                  </div>
                  <Choice value={a?.result ?? null} number={x.type === "number"} label={x.text} delay={wave ? Math.min(n, 14) * 45 : 0}
                    onChange={(r) => set(x.id, r === null ? null : { result: r, note: r === "defect" ? a?.note ?? "" : "", value: r === "ok" ? a?.value : undefined })} />
                </div>

                {x.type === "number" && (!a || a.result === "ok") && (
                  <div className="mt-3 pl-11">
                    <label className="flex max-w-sm items-baseline gap-2 border-b-2 border-control pb-1 focus-within:border-primary">
                      <span className="sr-only">{x.text}{x.unit ? ` in ${x.unit}` : ""}</span>
                      <input inputMode="decimal" autoComplete="off" value={a?.value ?? ""} placeholder={prev !== null ? fmtNumber(prev) : "0"}
                        onChange={(e) => set(x.id, e.target.value.trim() ? { result: "ok", note: "", value: e.target.value } : null)}
                        className="tnum min-w-0 flex-1 bg-transparent font-display text-[29px] font-light leading-none outline-none placeholder:text-line" />
                      {x.unit && <span className="text-[14.5px] text-muted">{x.unit}</span>}
                    </label>
                    <p className="mt-1.5 text-[13.5px] text-muted">{prev !== null ? `Letztes Mal ${fmtNumber(prev)}${x.unit ? ` ${x.unit}` : ""}` : "Erster Wert"}{v === null && a?.value ? " · keine gültige Zahl" : ""}</p>
                    {warn && <p role="status" className="mt-1 flex items-center gap-1.5 text-[13.5px] font-semibold text-danger"><Icon name="alert" size={16} />{warn}</p>}
                  </div>
                )}

                {a?.result === "defect" && (
                  <Reveal><div className="mt-3 pl-11">
                    <Field label="Was ist kaputt?" hint={x.critical ? "Wird kritischer Auftrag: Abschluss mit Foto und zweiter Person." : "Wird Auftrag, Priorität Hoch."}>
                      <textarea className={cx(inputCls, "text-[16px]")} rows={2} value={a.note} autoFocus={!a.note}
                        onChange={(e) => set(x.id, { result: "defect", note: e.target.value })} placeholder="z. B. Netz am Kletterturm eingerissen" />
                    </Field>
                    <PhotoField files={photos[x.id] ?? []} onChange={(f) => setPhotos((p) => ({ ...p, [x.id]: f }))} />
                  </div></Reveal>
                )}
              </li>
            );
          })}
        </ol>

        <div className="mt-8 grid gap-4 px-3 sm:grid-cols-[minmax(0,1fr)_160px]">
          <Field label="Bemerkung" hint="Optional, erscheint im Nachweis.">
            <textarea className={inputCls} rows={2} value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} placeholder="z. B. Sand nachgefüllt" />
          </Field>
          <Field label="Aufwand in Minuten" hint={plan.estimateMinutes ? `Geschätzt ${minutesLabel(plan.estimateMinutes)}` : "Optional"}>
            <input inputMode="numeric" className={cx(inputCls, "tnum")} value={draft.minutes} onChange={(e) => setDraft((d) => ({ ...d, minutes: e.target.value }))} placeholder={plan.estimateMinutes ? String(plan.estimateMinutes) : "–"} aria-invalid={minutesBad} />
          </Field>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-5 md:px-10">
          <p className="min-w-0 flex-1 text-[13.5px] text-muted" role="status">
            {blocking.length ? <span className="font-semibold text-danger">{blocking.length === 1 ? "Ein Punkt braucht" : `${blocking.length} Punkte brauchen`} noch eine Angabe.</span>
              : open.length ? `${open.length} ${open.length === 1 ? "Punkt" : "Punkte"} offen. Werden als nicht geprüft festgehalten.`
              : defects.length ? `${defects.length} ${defects.length === 1 ? "Mangel wird Auftrag" : "Mängel werden Aufträge"}.` : "Alles erfasst."}
            {error && <span role="alert" className="block font-semibold text-danger">{error}</span>}
          </p>
          {confirmOpen && open.length > 0 && !blocking.length ? (
            <span className="flex gap-2">
              <Button variant="quiet" onClick={() => setConfirmOpen(false)}>Weiter prüfen</Button>
              <Button variant="primary" disabled={busy} onClick={() => void finish()}>{busy ? "Speichert …" : "Trotzdem abschliessen"}</Button>
            </span>
          ) : (
            <Button variant="primary" disabled={busy || blocking.length > 0 || minutesBad || answered.length === 0} onClick={() => (open.length ? setConfirmOpen(true) : void finish())} className="min-h-12 px-6">
              {busy ? "Speichert …" : "Abschliessen"}<Icon name="arrow-right" size={20} />
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

/** In Ordnung · Mangel · Trifft nicht zu. Nochmals tippen nimmt die Antwort zurück. */
function Choice({ value, number, label, onChange, delay = 0 }: { value: Result | null; number: boolean; label: string; onChange(v: Result | null): void; delay?: number }) {
  // Zähler: der Wert ist die Antwort; hier nur Mangel oder trifft nicht zu.
  const opt: [Result, string][] = [...(number ? [] : [["ok", "In Ordnung"] as [Result, string]]), ["defect", "Mangel"], ["na", "n. z."]];
  return (
    <span role="radiogroup" aria-label={label} className="ml-11 inline-flex shrink-0 rounded-full border border-control bg-surface p-0.5 sm:ml-0">
      {opt.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} title={v === "na" ? "Trifft nicht zu" : undefined}
          onClick={() => onChange(value === v ? null : v)}
          className={cx("inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold transition-[background-color,color,transform] duration-[160ms] active:scale-95",
            value === v ? (v === "defect" ? "bg-danger text-white" : v === "ok" ? "bg-primary text-on-primary" : "bg-ink/80 text-canvas") : "text-muted hover:text-ink")}>
          {v === "ok" && (value === "ok" ? <Tick delay={delay} /> : <Icon name="check" size={16} />)}{v === "defect" && <Icon name="alert" size={16} />}{l}
        </button>
      ))}
    </span>
  );
}

export default function RunPage() {
  return <Suspense fallback={<div className="p-4 md:p-8"><Loading /></div>}><Run /></Suspense>;
}
