"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { can, minutesLabel, scheduleLabel, type ControlPlan, type ControlPlanDraft } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDate, fmtDateTime, fmtWhen, locationCode, locationPath } from "@/lib/format";
import { RecurringForm } from "@/components/recurring-form";
import { kindIcon } from "@/components/controls";
import { BackLink, Button, Code, cx, Empty, Field, Icon, inputCls, LinkButton, listCls, Loading, Notice, Section } from "@/components/ui";
import { DateBox } from "@/components/fields";
import { Erfolg } from "@/components/motion";

const toDraft = (p: ControlPlan): ControlPlanDraft => ({
  name: p.name, kind: p.kind, locationId: p.locationId, intervalDays: p.intervalDays, items: p.items, firstDueAt: p.nextDueAt,
  schedule: p.schedule ?? null, estimateMinutes: p.estimateMinutes ?? null, ownerId: p.ownerId ?? null, assetId: p.assetId ?? null,
});
const PAUSE: [number, string][] = [[7, "1 Woche"], [14, "2 Wochen"], [28, "4 Wochen"]];
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(0, 0, 0, 0); return d; };

/** Eine wiederkehrende Arbeit: erledigen, Verlauf; für die Leitung ändern, aussetzen, beenden. */
function Detail() {
  const id = useSearchParams().get("id") ?? "";
  const { repo, me, members, refresh } = useApp();
  const data = useData(async (r) => ({ plan: await r.controlPlan(id), runs: await r.controlRuns(id), locations: await r.locations(), assets: await r.assets() }), [id]);
  const [edit, setEdit] = useState(false);
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "info" | "danger"; text: string; done?: boolean } | null>(null);
  const [pauseDate, setPauseDate] = useState("");

  if (!data) return <Loading />;
  const { plan, runs, locations, assets } = data;
  if (!plan) return <Empty title="Nicht gefunden" action={<BackLink href="/wiederkehrend">Wiederkehrend</BackLink>}>Auf diesem Gerät nicht vorhanden.</Empty>;
  const canPlan = can(me.role, "control.plan");
  const canRun = can(me.role, "control.run");
  const now = new Date();
  const paused = !!plan.pausedUntil && new Date(plan.pausedUntil) > now;
  const late = plan.active && !paused && new Date(plan.nextDueAt) < now;
  const asset = assets.find((a) => a.id === plan.assetId);
  const mins = minutes.trim() ? Math.round(Number(minutes.replace(",", "."))) : null;
  const minutesBad = mins !== null && (!Number.isFinite(mins) || mins < 1 || mins > 1440);

  const run = async <T,>(f: () => Promise<{ ok: true; value: T } | { ok: false; message?: string }>, ok: string) => {
    setBusy(true); setMsg(null);
    const res = await f();
    setBusy(false);
    if (!res.ok) { setMsg({ tone: "danger", text: res.message ?? "Nicht gespeichert." }); return false; }
    setMsg({ tone: "info", text: ok, done: ok.startsWith("Erledigt") }); if (ok.startsWith("Erledigt")) navigator.vibrate?.(30); refresh(); return true;
  };
  const complete = async () => {
    if (minutesBad) return;
    const done = await run(() => repo.completeControl(plan.id, plan.version, [], me, { note: note.trim() || null, minutes: mins }), "Erledigt. Der nächste Termin steht.");
    if (done) { setNote(""); setMinutes(""); }
  };
  const pause = (until: Date | null) => run(() => repo.pauseControlPlan(plan.id, plan.version, until ? until.toISOString() : null, me), until ? `Ausgesetzt bis ${fmtDate(until.toISOString())}.` : "Läuft wieder.");
  const setActive = (active: boolean) => run(() => repo.updateControlPlan(plan.id, plan.version, toDraft(plan), active, me), active ? "Läuft wieder." : "Beendet. Bleibt im Verlauf und im Export.");

  if (edit) {
    return (
      <>
        <button type="button" onClick={() => setEdit(false)} className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-[14.5px] text-muted hover:text-ink"><Icon name="arrow-left" size={16} />{plan.name}</button>
        <h1 className="mb-6 font-display text-[29px] tracking-[-0.02em]">Ändern</h1>
        <RecurringForm plan={plan} locations={locations.filter((l) => !l.archivedAt || l.id === plan.locationId)} assets={assets} members={members} saveLabel="Speichern" onCancel={() => setEdit(false)}
          onSave={async (draft) => {
            const res = await repo.updateControlPlan(plan.id, plan.version, draft, plan.active, me);
            if (!res.ok) return res.message ?? "Nicht gespeichert.";
            refresh(); setEdit(false); setMsg({ tone: "info", text: "Gespeichert." });
            return null;
          }} />
      </>
    );
  }

  return (
    <div className="max-w-3xl">
      <BackLink href="/wiederkehrend">Wiederkehrend</BackLink>
      <header className="mb-6 mt-1">
        <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-muted">
          <Code>{locationCode(plan.locationId, locations)}</Code>{locationPath(plan.locationId, locations)}
          <span className="inline-flex items-center gap-1"><Icon name={plan.items.length ? kindIcon[plan.kind] : "repeat"} size={16} />{plan.items.length ? `Kontrolle · ${plan.items.length} Punkte` : "Arbeit"}</span>
        </p>
        <h1 className="font-display text-[34px] font-normal leading-[1.05] tracking-[-0.03em] md:text-[42px]">{plan.name}</h1>
      </header>

      {msg?.done ? (
        <div key={plan.version} role="status" className="mb-6 flex items-center gap-4">
          <Erfolg size={48} tone="primary" />
          <p className="ar-in min-w-0" style={{ animationDelay: "200ms" }}>
            <span className="block font-display text-[22px] leading-tight tracking-[-0.02em]">Erledigt</span>
            <span className="block text-[13.5px] text-muted">Nächster Termin {fmtDateTime(plan.nextDueAt)}.</span>
          </p>
        </div>
      ) : msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <dl className="mb-8 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 text-[14.5px] sm:grid-cols-4">
        <div><dt className="text-[13.5px] text-muted">Nächstes Mal</dt><dd className={cx("tnum mt-0.5 flex items-center gap-2 font-semibold")}>{late && <span className="h-2 w-2 rounded-full bg-late" aria-hidden />}{!plan.active ? "beendet" : paused ? `ausgesetzt bis ${fmtDate(plan.pausedUntil!)}` : late ? `seit ${fmtWhen(plan.nextDueAt)}` : fmtWhen(plan.nextDueAt)}</dd></div>
        <div><dt className="text-[13.5px] text-muted">Wie oft</dt><dd className="mt-0.5 font-semibold">{scheduleLabel(plan.schedule, plan.intervalDays)}</dd></div>
        <div><dt className="text-[13.5px] text-muted">Aufwand</dt><dd className="mt-0.5 font-semibold">{plan.estimateMinutes ? `≈ ${minutesLabel(plan.estimateMinutes)}` : "–"}</dd></div>
        <div><dt className="text-[13.5px] text-muted">Wer</dt><dd className="mt-0.5 font-semibold">{plan.ownerId ? members.find((m) => m.id === plan.ownerId)?.displayName ?? "–" : "Team"}</dd></div>
        {asset && <div className="col-span-2"><dt className="text-[13.5px] text-muted">Objekt</dt><dd className="mt-0.5 font-semibold"><Link href={`/inventar/objekt?id=${asset.id}`} className="underline underline-offset-4">{asset.name}</Link></dd></div>}
      </dl>

      {plan.active && canRun && (
        plan.items.length ? (
          <div className="mb-8"><LinkButton href={`/kontrollen/durchfuehren?id=${plan.id}`} variant="primary" className="min-h-14 px-7 text-[16px]"><Icon name="checklist" size={20} />Checkliste öffnen</LinkButton></div>
        ) : (
          <section aria-label="Erledigen" className="mb-8 rounded-lg bg-surface p-4 md:p-5">
            <div className="grid gap-x-4 sm:grid-cols-[minmax(0,1fr)_150px]">
              <Field label="Bemerkung" hint="Optional.">
                <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. nur vordere Wiese" />
              </Field>
              <Field label="Minuten" hint={plan.estimateMinutes ? `Geschätzt ${minutesLabel(plan.estimateMinutes)}` : "Optional."} error={minutesBad ? "Zahl, z. B. 90." : null}>
                <input inputMode="numeric" className={cx(inputCls, "tnum")} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder={plan.estimateMinutes ? String(plan.estimateMinutes) : "–"} />
              </Field>
            </div>
            <Button variant="primary" disabled={busy || minutesBad} onClick={() => void complete()} className="min-h-12 w-full px-6 sm:w-auto"><Icon name="check" size={20} />{busy ? "Speichert …" : "Erledigt"}</Button>
          </section>
        )
      )}

      {canPlan && (
        <Section title="Planen">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setEdit(true)}><Icon name="edit" size={20} />Ändern</Button>
            {plan.active && (paused ? (
              <Button variant="secondary" disabled={busy} onClick={() => void pause(null)}>Fortsetzen</Button>
            ) : (
              <details className="relative">
                <summary className="inline-flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-full border border-control bg-surface px-5 text-[14.5px] font-semibold hover:bg-selected">Aussetzen</summary>
                <div className="absolute left-0 z-10 mt-2 w-72 rounded-lg border border-line bg-canvas p-3 shadow-lg">
                  <p className="mb-2 text-[13.5px] text-muted">Ferien, Umbau, Schliessung. Termine bis dahin fallen weg.</p>
                  <div className="flex flex-wrap gap-1.5">
                    {PAUSE.map(([d, l]) => <Button key={d} variant="secondary" className="min-h-10 px-3.5 text-[13.5px]" onClick={() => void pause(inDays(d))}>{l}</Button>)}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <DateBox ariaLabel="Ausgesetzt bis" className="!mb-0 min-w-0 flex-1" value={pauseDate} onChange={setPauseDate} min={new Date().toLocaleDateString("sv-SE")} />
                    <Button variant="primary" disabled={!pauseDate} className="min-h-12 px-4 text-[13.5px]" onClick={() => void pause(new Date(`${pauseDate}T00:00`))}>Bis dann</Button>
                  </div>
                </div>
              </details>
            ))}
            {plan.active
              ? <Button variant="quiet" disabled={busy} onClick={() => { if (window.confirm(`«${plan.name}» beenden? Der Verlauf bleibt.`)) void setActive(false); }}>Beenden</Button>
              : <Button variant="secondary" disabled={busy} onClick={() => void setActive(true)}>Wieder aufnehmen</Button>}
          </div>
        </Section>
      )}

      {plan.items.length > 0 && (
        <Section title="Punkte" aside={`${plan.items.length}`}>
          <ol className={listCls}>
            {plan.items.map((it, n) => (
              <li key={it.id} className="flex gap-3 px-3 py-2.5 text-[14.5px]">
                <span className="tnum w-6 shrink-0 text-muted">{n + 1}</span>
                <span className="min-w-0 flex-1">{it.text}{it.type === "number" ? <span className="text-muted"> · Zahl{it.unit ? ` in ${it.unit}` : ""}</span> : null}</span>
                {it.critical && <Icon name="alert" size={16} label="Sicherheit" className="mt-0.5 text-danger" />}
              </li>
            ))}
          </ol>
        </Section>
      )}

      <Section title="Verlauf" aside={runs.length ? `${runs.length}` : undefined}>
        {runs.length === 0 ? <p className="px-3 text-[14.5px] text-muted">Noch nie erledigt.</p> : (
          <ul className={listCls}>
            {runs.slice(0, 20).map((r) => {
              const defects = r.results.filter((x) => x.result === "defect").length;
              const open = r.results.filter((x) => x.result === "open").length;
              return (
                <li key={r.id} className="flex items-start gap-3 px-3 py-3">
                  <Icon name={defects ? "alert" : "check"} size={20} className={cx("mt-0.5", defects ? "text-warning" : "text-success")} />
                  <span className="min-w-0 flex-1">
                    <span className="tnum block font-semibold">{fmtDateTime(r.finishedAt)}</span>
                    <span className="block text-[13.5px] text-muted">
                      {[members.find((m) => m.id === r.actorId)?.displayName, r.minutes ? minutesLabel(r.minutes) : null, defects ? `${defects} ${defects === 1 ? "Mangel" : "Mängel"}` : null, open ? `${open} nicht geprüft` : null].filter(Boolean).join(" · ")}
                    </span>
                    {r.note && <span className="mt-1 block text-[14.5px]">{r.note}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

export default function RecurringDetailPage() {
  return <Suspense fallback={<Loading />}><Detail /></Suspense>;
}
