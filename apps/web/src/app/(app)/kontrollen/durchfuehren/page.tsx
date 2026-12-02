"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { can, fmtNumber, intervalLabel, valueHint, type ControlResultValue, type WorkOrder } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, locationCode, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { PhotoField } from "@/components/photo-field";
import { BackLink, Button, Code, cx, Empty, Field, Icon, inputCls, LinkButton, Loading } from "@/components/ui";

type Answer = { result: ControlResultValue; note: string; value?: string };
/** Zahl wie auf dem Zähler: «12'345,6» oder «12345.6». */
const parseNumber = (s: string | undefined): number | null => {
  const t = (s ?? "").replace(/['’\s]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
};
const draftKey = (id: string) => `a-real.kontrolle.${id}`;

/**
 * Kontrolle vor Ort (ADR 0016): die Fläche zeigt einen Prüfpunkt, daneben stehen alle Punkte als nummerierte Liste.
 * Mangel verlangt eine Beschreibung. Erst «Abschliessen» schreibt den Durchgang und legt Aufträge an.
 * Antworten (ohne Fotos) überstehen Neuladen.
 */
function Run() {
  const id = useSearchParams().get("id") ?? "";
  const { repo, me, refresh } = useApp();
  const data = useData(async (r) => ({ plan: await r.controlPlan(id), locations: await r.locations(), last: (await r.controlRuns(id))[0] ?? null }), [id]);
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => {
    if (typeof window === "undefined") return {};
    try { return JSON.parse(sessionStorage.getItem(draftKey(id)) ?? "{}") as Record<string, Answer>; } catch { return {}; }
  });
  const [photos, setPhotos] = useState<Record<string, File[]>>({});
  const [step, setStep] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ orders: WorkOrder[]; nextDueAt: string } | null>(null);
  useEffect(() => { if (!done) sessionStorage.setItem(draftKey(id), JSON.stringify(answers)); }, [answers, id, done]);

  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
  const { plan, locations, last } = data;
  const lastValue = (itemId: string) => last?.results.find((r) => r.itemId === itemId)?.value ?? null;
  if (!plan) return <div className="p-4 md:p-8"><Empty title="Kontrolle nicht gefunden" action={<BackLink href="/kontrollen">Zu den Kontrollen</BackLink>}>Auf diesem Gerät nicht vorhanden.</Empty></div>;
  if (!can(me.role, "control.run")) return <div className="p-4 md:p-8"><Empty title="Kontrollen führt die Hauswartung durch" action={<LinkButton href="/meldungen/neu" variant="primary">Melden</LinkButton>} /></div>;

  const items = plan.items;
  const incomplete = (x: (typeof items)[number]) => {
    const r = answers[x.id];
    return !r || (r.result === "defect" && !r.note.trim()) || (x.type === "number" && r.result === "ok" && parseNumber(r.value) === null);
  };
  const firstOpen = items.findIndex(incomplete);
  const current = step ?? (firstOpen === -1 ? items.length : firstOpen);
  const answered = items.filter((it) => answers[it.id]).length;
  const defects = items.filter((it) => answers[it.id]?.result === "defect");

  const set = (itemId: string, a: Answer) => setAnswers((x) => ({ ...x, [itemId]: a }));
  const go = (n: number | null) => { setStep(n === null ? null : Math.max(0, Math.min(items.length, n))); window.scrollTo({ top: 0 }); };
  const two = (n: number) => String(n).padStart(2, "0");
  const resultText = (r: ControlResultValue) => (r === "ok" ? "In Ordnung" : r === "defect" ? "Mangel" : "Trifft nicht zu");

  const lime = "inline-flex min-h-16 items-center justify-center gap-3 rounded-full bg-lime px-9 text-[18px] font-semibold text-[#0A2724] transition-colors duration-[120ms] hover:bg-lime-hover disabled:opacity-60";
  const ghost = "inline-flex min-h-16 items-center justify-center gap-3 rounded-full border border-stage-line px-7 text-[16px] font-semibold text-stage-text transition-colors duration-[120ms] hover:bg-stage-2";
  const stage = "flex min-h-[calc(100dvh-56px)] min-w-0 flex-col bg-stage px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-2 text-stage-text md:min-h-[calc(100dvh-64px)] md:px-8 md:pb-12 md:pt-4 lg:px-12";
  const title = "font-display text-[32px] font-normal leading-[1.04] tracking-[-0.03em] lg:text-[clamp(34px,3.6vw,54px)]";

  if (done) {
    return (
      <section className={stage}>
        <div className="my-auto max-w-3xl py-10 motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)]">
          <p className="mb-6 flex items-center gap-3 text-[14.5px] text-stage-muted"><Code on>{locationCode(plan.locationId, locations)}</Code>Kontrolle</p>
          <h1 className={title}>Abgeschlossen <span className="font-light italic text-stage-dim">{plan.name}</span></h1>
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-[14.5px]">
            <div><dt className="text-stage-dim">Nächste</dt><dd className="tnum mt-1 text-[16px]">{fmtDateTime(done.nextDueAt)}</dd></div>
            <div><dt className="text-stage-dim">Mängel</dt><dd className="tnum mt-1 text-[16px]">{done.orders.length || "Keine"}</dd></div>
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
            <Link href="/" className={cx(lime, "flex-1 sm:flex-none")}>Heute<Icon name="arrow-right" size={20} /></Link>
            <Link href="/kontrollen" className={ghost}>Kontrollen</Link>
          </div>
        </div>
      </section>
    );
  }

  const finish = async () => {
    setBusy(true); setError(null);
    try {
      const results = await Promise.all(items.map(async (it) => ({
        itemId: it.id, result: answers[it.id]!.result, note: answers[it.id]!.note || null, value: it.type === "number" && answers[it.id]!.result === "ok" ? parseNumber(answers[it.id]!.value) : null,
        photos: answers[it.id]!.result === "defect" ? await Promise.all((photos[it.id] ?? []).map((f) => preparePhoto(f))) : [],
      })));
      const res = await repo.completeControl(plan.id, plan.version, results, me);
      if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
      sessionStorage.removeItem(draftKey(id));
      setDone({ orders: res.value.orders, nextDueAt: (await repo.controlPlan(plan.id))?.nextDueAt ?? plan.nextDueAt });
      refresh();
    } catch {
      setError("Foto nicht lesbar. Entfernen oder anderes wählen.");
    } finally { setBusy(false); }
  };


  const it = current < items.length ? items[current]! : null;
  const a = it ? answers[it.id] : undefined;
  const choose = (result: ControlResultValue) => {
    if (!it) return;
    set(it.id, { result, note: result === "defect" ? a?.note ?? "" : "" });
    // Beim Mangel auf diesem Punkt bleiben, bis die Beschreibung steht; sonst zum nächsten offenen Punkt.
    if (result === "defect") setStep(current); else go(null);
  };

  return (
    <div className="grid md:grid-cols-[minmax(0,1fr)_340px] lg:grid-cols-[minmax(0,1fr)_400px]">
      <section aria-label={it ? `Prüfpunkt ${current + 1} von ${items.length}` : "Übersicht"} className={stage}>
        <Link href="/kontrollen" className="-ml-2 inline-flex min-h-11 items-center gap-1.5 self-start rounded-full px-2 text-[14.5px] text-stage-muted hover:text-stage-text">
          <Icon name="arrow-right" size={20} className="rotate-180" />{plan.name}
        </Link>
        {/* Fortschritt: ein Segment pro Prüfpunkt, antippbar */}
        <ol className="flex gap-1" aria-label={`${answered} von ${items.length} Prüfpunkten beantwortet`}>
          {items.map((x, n) => {
            const r = answers[x.id]?.result;
            return (
              <li key={x.id} className="flex-1">
                <button type="button" onClick={() => go(n)} aria-current={n === current ? "step" : undefined} aria-label={`Prüfpunkt ${n + 1}${r ? `, ${resultText(r)}` : ""}`} className="flex h-11 w-full items-center">
                  <span className={cx("block h-1 w-full rounded-full transition-colors duration-[200ms]", n === current ? "bg-lime" : r === "defect" ? "bg-hazard" : r === "ok" ? "bg-mint" : r ? "bg-stage-dim" : "bg-stage-line")} />
                </button>
              </li>
            );
          })}
        </ol>

        {it ? (
          <div key={it.id} className="flex flex-1 flex-col motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14.5px] text-stage-muted">
              <Code on>{locationCode(plan.locationId, locations)}</Code>
              <span className="tnum">{two(current + 1)} / {two(items.length)}</span>
              {it.critical && <span className="inline-flex items-center gap-1.5 font-semibold text-hazard"><Icon name="alert" size={16} />Sicherheit</span>}
            </p>
            <h1 className={cx(title, "mt-6 max-w-4xl")}>{it.text}</h1>
            {it.hint && <p className="mt-4 max-w-2xl text-[16px] text-stage-muted">{it.hint}</p>}

            {it.type === "number" && a?.result !== "defect" ? (() => {
              const v = parseNumber(a?.value);
              const prev = lastValue(it.id);
              const warn = valueHint(it, v, prev, plan.kind);
              return (
                <div className="mt-8 max-w-2xl motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
                  <label className="block">
                    <span className="sr-only">{it.text}{it.unit ? ` in ${it.unit}` : ""}</span>
                    <span className="flex items-baseline gap-3 border-b-2 border-stage-line pb-2 focus-within:border-lime">
                      <input inputMode="decimal" autoComplete="off" autoFocus value={a?.value ?? ""} placeholder={prev !== null ? fmtNumber(prev) : "0"}
                        onChange={(e) => set(it.id, { result: "ok", note: "", value: e.target.value })}
                        onKeyDown={(e) => { if (e.key === "Enter" && v !== null) go(null); }}
                        className="tnum min-w-0 flex-1 bg-transparent font-display text-[48px] font-light leading-none tracking-[-0.03em] text-stage-text outline-none placeholder:text-stage-line lg:text-[62px]" />
                      {it.unit && <span className="shrink-0 text-[20px] text-stage-muted">{it.unit}</span>}
                    </span>
                  </label>
                  <p className="mt-3 text-[14.5px] text-stage-muted">{prev !== null ? `Letztes Mal: ${fmtNumber(prev)}${it.unit ? ` ${it.unit}` : ""}${last ? `, ${fmtDateTime(last.finishedAt)}` : ""}` : "Erster Wert für diesen Punkt."}</p>
                  {warn && <p role="status" className="mt-2 flex items-center gap-2 text-[14.5px] font-semibold text-hazard"><Icon name="alert" size={16} />{warn}</p>}
                  <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap sm:items-center">
                    <button type="button" disabled={v === null} onClick={() => go(null)} className={cx(lime, "sm:min-w-64")}>Weiter<Icon name="arrow-right" size={20} /></button>
                    <button type="button" onClick={() => choose("defect")} className={ghost}><span className="h-2 w-2 rounded-full bg-hazard" aria-hidden />Mangel</button>
                    <button type="button" onClick={() => choose("na")} aria-pressed={a?.result === "na"} className={cx("inline-flex min-h-12 items-center justify-center rounded-full px-5 text-[14.5px] hover:text-stage-text", a?.result === "na" ? "text-stage-text underline underline-offset-4" : "text-stage-muted")}>Trifft nicht zu</button>
                  </div>
                </div>
              );
            })() : a?.result === "defect" ? (
              <div className="mt-8 max-w-2xl rounded-lg bg-canvas p-5 text-ink motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)] lg:p-8">
                <Field label="Mangel" hint={it.critical ? "Wird kritischer Auftrag: Abschluss mit Foto und zweiter Person." : "Wird Auftrag, Priorität Hoch."}>
                  <textarea className={cx(inputCls, "text-[16px]")} rows={2} value={a.note} onChange={(e) => set(it.id, { result: "defect", note: e.target.value })} placeholder="z. B. Netz am Kletterturm eingerissen" autoFocus />
                </Field>
                <PhotoField files={photos[it.id] ?? []} onChange={(f) => setPhotos((x) => ({ ...x, [it.id]: f }))} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" disabled={!a.note.trim()} onClick={() => go(null)} className="min-h-14 w-full text-[16px] sm:w-auto sm:min-w-48">Weiter<Icon name="arrow-right" size={20} /></Button>
                  <Button variant="quiet" onClick={() => choose("ok")} className="min-h-14 w-full sm:w-auto">Doch in Ordnung</Button>
                </div>
              </div>
            ) : (
              <div className="mt-auto grid gap-3 pt-10 sm:flex sm:flex-wrap sm:items-center">
                <button type="button" onClick={() => choose("ok")} aria-pressed={a?.result === "ok"} className={cx(lime, "sm:min-w-64")}><Icon name="check" />In Ordnung</button>
                <button type="button" onClick={() => choose("defect")} className={ghost}><span className="h-2 w-2 rounded-full bg-hazard" aria-hidden />Mangel</button>
                <button type="button" onClick={() => choose("na")} aria-pressed={a?.result === "na"} className={cx("inline-flex min-h-12 items-center justify-center rounded-full px-5 text-[14.5px] hover:text-stage-text", a?.result === "na" ? "text-stage-text underline underline-offset-4" : "text-stage-muted")}>Trifft nicht zu</button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-1 flex-col motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14.5px] text-stage-muted">
              <Code on>{locationCode(plan.locationId, locations)}</Code><span>{locationPath(plan.locationId, locations)} · {intervalLabel(plan.intervalDays)}</span>
            </p>
            <h1 className={cx(title, "mt-6")}>
              <span className="tnum">{items.length}</span> geprüft <span className="font-light italic text-stage-dim">{defects.length ? `${defects.length} ${defects.length === 1 ? "Mangel" : "Mängel"}` : "ohne Mangel"}</span>
            </h1>
            {defects.length > 0 && (
              <ul className="mt-8 max-w-2xl border-b border-stage-line">
                {defects.map((d) => (
                  <li key={d.id} className="flex items-start gap-3 border-t border-stage-line py-3 text-[16px]">
                    <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-hazard" aria-hidden />
                    <span className="min-w-0 flex-1">{answers[d.id]!.note}<span className="block text-[13.5px] text-stage-dim">{d.critical ? "Auftrag, kritisch" : "Auftrag, Priorität Hoch"}{(photos[d.id]?.length ?? 0) > 0 ? ` · ${photos[d.id]!.length} Foto` : ""}</span></span>
                  </li>
                ))}
              </ul>
            )}
            {error && <p role="alert" className="mt-6 text-[14.5px] font-semibold text-hazard">{error}</p>}
            <div className="mt-auto pt-10">
              <button type="button" disabled={busy || firstOpen !== -1} onClick={() => void finish()} className={cx(lime, "w-full sm:w-auto sm:min-w-64")}>
                {busy ? "Speichert …" : "Abschliessen"}<Icon name="arrow-right" size={20} />
              </button>
              <p className="mt-3 text-[13.5px] text-stage-dim">Du bestätigst, die Punkte vor Ort geprüft zu haben.</p>
            </div>
          </div>
        )}
      </section>

      <aside className="min-w-0 bg-canvas px-2 pb-16 pt-6 md:px-4 md:py-8 lg:px-6">
        <div className="mb-2 flex items-baseline justify-between gap-3 px-3 md:mb-4">
          <h2 className="font-display text-[20px] font-medium tracking-[-0.02em] md:text-[25px]">Punkte</h2>
          <p className="tnum text-[13.5px] text-muted">{answered} / {items.length}</p>
        </div>
        <ol className="border-b border-line">
          {items.map((x, n) => {
            const r = answers[x.id];
            return (
              <li key={x.id} className={cx("border-t border-line", n === current && "bg-selected")}>
                <button type="button" onClick={() => go(n)} aria-current={n === current ? "step" : undefined} className="flex min-h-16 w-full items-start gap-4 rounded-sm px-3 py-4 text-left transition-colors duration-[120ms] hover:bg-selected">
                  <span className="tnum w-11 shrink-0 font-display text-[29px] font-light leading-none text-muted" aria-hidden>{two(n + 1)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold leading-snug">{x.text}</span>
                    {r && (
                      <span className={cx("mt-1 flex items-start gap-2 text-[13.5px]", r.result === "defect" ? "font-semibold text-danger" : "text-muted")}>
                        {r.result !== "na" && <Icon name={r.result === "defect" ? "alert" : "check"} size={16} className={cx("mt-0.5", r.result === "ok" && "text-success")} />}
                        {r.result === "defect" ? `Mangel${r.note.trim() ? ` · ${r.note.trim()}` : ""}` : x.type === "number" && r.result === "ok" ? (parseNumber(r.value) !== null ? `${fmtNumber(parseNumber(r.value)!)}${x.unit ? ` ${x.unit}` : ""}` : "Zahl fehlt") : resultText(r.result)}
                      </span>
                    )}
                    {!r && x.critical && <span className="mt-1 block text-[13.5px] text-muted">Sicherheit</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {firstOpen === -1 && it && (
          <button type="button" onClick={() => go(null)} className="mt-2 inline-flex min-h-12 items-center gap-2 px-3 text-[14.5px] font-semibold">Übersicht<Icon name="arrow-right" size={20} /></button>
        )}
      </aside>
    </div>
  );
}

export default function RunPage() {
  return <Suspense fallback={<div className="p-4 md:p-8"><Loading /></div>}><Run /></Suspense>;
}
