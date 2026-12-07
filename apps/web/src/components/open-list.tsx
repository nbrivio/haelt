"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { can, type ControlPlan, type Issue, type OrderAction, type WorkOrder } from "@a-real/domain";
import { useApp } from "@/lib/app";
import type { OpenEntry } from "@/lib/open";
import { cx, Icon } from "@/components/ui";
import { SwipeRow } from "@/components/swipe";
import { Erfolg, Ring, Tick } from "@/components/motion";

/**
 * «Erledigt» in einem Tipp (ADR 0025), geteilt von «Aufgaben» und «Start».
 * Mit «Rückgängig» (Audit 1.18, Nr. 5): die Zeile gleitet sofort weg, der Befehl geht erst nach fünf Sekunden raus,
 * wie beim Löschen per Wischen. Ein Fehltipp mit Handschuh kostet damit nichts.
 */
export function useQuickDone(data: { orders: WorkOrder[]; plans: ControlPlan[] } | null | undefined) {
  const { me, repo, refresh } = useApp();
  const busy: string | null = null;
  const [done, setDone] = useState<{ key: string; title: string; href: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const job = useRef<{ key: string; run: () => Promise<boolean>; timer: number } | null>(null);
  const flush = useCallback(async () => {
    const j = job.current;
    if (!j) return;
    job.current = null;
    window.clearTimeout(j.timer);
    const ok = await j.run();
    setDone((d) => (d?.key === j.key ? null : d));
    if (!ok) setFailed(j.key);
    refresh();
  }, [refresh]);
  // Seite verlassen: was erledigt ist, bleibt erledigt
  useEffect(() => () => { void flush(); }, [flush]);
  const run = (e: OpenEntry) => async () => {
    if (!data) return false;
    if (e.quick?.kind === "plan") {
      const p = data.plans.find((x) => x.id === e.id);
      return !!p && (await repo.completeControl(p.id, p.version, [], me)).ok;
    }
    if (e.quick?.kind === "order") {
      let o: WorkOrder | undefined = (await repo.orders()).find((x) => x.id === e.id);
      for (const step of e.quick.steps) {
        if (!o) break;
        const action: OrderAction = step === "assign" ? { type: "assign", ownerId: me.id } : step === "start" ? { type: "start" } : { type: "complete", summary: "Erledigt" };
        const r = await repo.transition(o.id, o.version, action, [], me);
        if (!r.ok) { o = undefined; break; }
        o = r.value;
      }
      return !!o && o.status === "completed";
    }
    return false;
  };
  const quickDone = async (e: OpenEntry) => {
    if (!data || !e.quick) return;
    await flush();
    setFailed(null);
    // Erst wegleiten, dann aus der Liste nehmen: man sieht, was passiert ist (ADR 0029)
    setLeaving(e.key);
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => {
      setDone({ key: e.key, title: e.title, href: e.href }); setLeaving(null);
      job.current = { key: e.key, run: run(e), timer: window.setTimeout(() => void flush(), 5000) };
    }, reduce ? 0 : 520);
  };
  const undo = useCallback(() => {
    if (job.current) window.clearTimeout(job.current.timer);
    job.current = null;
    setDone(null);
  }, []);
  return { busy, failed, done, leaving, quickDone, undo };
}

/**
 * Löschen per Wischen mit «Rückgängig» (ADR 0033): die Zeile verschwindet sofort, der Befehl geht erst nach
 * fünf Sekunden raus. Aufträge werden abgebrochen, Meldungen verworfen; beides bleibt im Verlauf und im Prüfpfad.
 * Generisch nutzbar: remove(key, title, run) für jede Art von Eintrag.
 */
export function useUndoDelete() {
  const { refresh } = useApp();
  const [pending, setPending] = useState<{ key: string; title: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const job = useRef<{ key: string; run: () => Promise<boolean>; timer: number } | null>(null);
  const flush = useCallback(async () => {
    const j = job.current;
    if (!j) return;
    job.current = null;
    window.clearTimeout(j.timer);
    const ok = await j.run();
    setPending((p) => (p?.key === j.key ? null : p));
    if (!ok) setFailed("Konnte nicht gelöscht werden. Bitte im Eintrag selbst versuchen.");
    refresh();
  }, [refresh]);
  const remove = useCallback((key: string, title: string, run: () => Promise<boolean>) => {
    void flush();
    setFailed(null);
    setPending({ key, title });
    job.current = { key, run, timer: window.setTimeout(() => void flush(), 5000) };
  }, [flush]);
  const undo = useCallback(() => {
    if (job.current) window.clearTimeout(job.current.timer);
    job.current = null;
    setPending(null);
  }, []);
  // Seite verlassen: was gelöscht wurde, bleibt gelöscht
  useEffect(() => () => { void flush(); }, [flush]);
  useEffect(() => { if (!failed) return; const t = window.setTimeout(() => setFailed(null), 5000); return () => window.clearTimeout(t); }, [failed]);
  return { hidden: pending?.key ?? null, pending, failed, remove, undo };
}

/** Wer was in «Offen» per Wischen löschen darf, und wie. */
export function useDeleteEntry(data: { orders: WorkOrder[]; issues: Issue[] } | null | undefined) {
  const { me, repo } = useApp();
  const undo = useUndoDelete();
  const deletable = (e: OpenEntry) => {
    if (!data) return false;
    if (e.kind === "issue") return can(me.role, "issue.triage");
    if (e.kind !== "order") return false;
    const o = data.orders.find((x) => x.id === e.id);
    if (!o || o.status === "completed" || o.status === "cancelled") return false;
    return me.role === "lead" || (me.role === "caretaker" && (o.status === "open" || o.ownerId === me.id));
  };
  const del = (e: OpenEntry) => undo.remove(e.key, e.title, async () => {
    if (e.kind === "issue") return (await repo.dismissIssue(e.id, "Gelöscht", me)).ok;
    const o = (await repo.orders()).find((x) => x.id === e.id);
    if (!o) return false;
    return (await repo.transition(o.id, o.version, { type: "cancel", reason: "Gelöscht" }, [], me)).ok;
  });
  return { ...undo, deletable, del };
}

export function UndoToast({ pending, failed, onUndo }: { pending: { title: string } | null; failed: string | null; onUndo(): void }) {
  if (!pending && !failed) return null;
  return (
    <div role="status" key={pending?.title ?? failed} className="ar-toast fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full border border-stage-line bg-stage py-2 pl-5 pr-2 text-[14.5px] text-stage-text md:bottom-8">
      <Icon name={pending ? "trash" : "alert"} size={20} className="ar-pop text-lime" />
      <span className="truncate">{pending ? `«${pending.title}» gelöscht` : failed}</span>
      {pending && <button type="button" onClick={onUndo} className="rounded-full px-3 py-2 font-semibold text-lime underline-offset-4 hover:underline">Rückgängig</button>}
    </div>
  );
}

export function DoneToast({ done, onUndo }: { done: { title: string; href: string } | null; onUndo?(): void }) {
  if (!done) return null;
  return (
    <div role="status" className="ar-toast fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full border border-stage-line bg-stage py-2 pl-2 pr-2 text-[14.5px] text-stage-text md:bottom-8">
      <Erfolg key={done.href} size={28} /><span className="truncate">«{done.title}» erledigt</span>
      {onUndo && <button type="button" onClick={onUndo} className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 font-semibold text-lime underline-offset-4 hover:underline"><Icon name="undo" size={16} />Rückgängig</button>}
    </div>
  );
}

/**
 * Eine Zeile: wann links, was und wo in der Mitte, rechts «Erledigt» oder öffnen.
 * Mit onPick (Tablet, Liste und Detail nebeneinander) öffnet ein Tipp das Detail rechts statt einer neuen Seite.
 */
export function OpenRow({ e, busy, failed, onDone, onPick, current = false, leaving = false, i = 0, onDelete, deleteLabel }: {
  e: OpenEntry; busy: boolean; failed: boolean; onDone(): void; onPick?(): void; current?: boolean; leaving?: boolean; i?: number;
  /** Nach links wischen (ADR 0033); fehlt, wenn die Person diesen Eintrag nicht löschen darf. */
  onDelete?(): void; deleteLabel?: string;
}) {
  const body = (
    <>
      <span className={cx("tnum w-[5.25rem] shrink-0 text-[13.5px] leading-tight md:w-24", e.late && "whitespace-nowrap", e.late ? "font-semibold text-ink" : "text-muted")}>
        {e.danger && <Icon name="alert" size={16} className="mb-0.5 text-danger" />}
        {/* Überfällig: Datum mit Fliederpunkt, Rot nur bei Gefahr (ADR 0016, Audit 1.18 Nr. 6) */}
        {e.late && !e.danger && <span className="mb-0.5 mr-1.5 inline-block h-2 w-2 rounded-full bg-late align-middle" aria-hidden />}
        {e.when ?? "–"}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate text-[16px] font-semibold leading-snug transition-colors duration-[260ms]", leaving && "text-muted")}><span className={leaving ? "ar-strike" : undefined}>{e.title}</span></span>
        <span className="mt-0.5 block truncate text-[13.5px] text-muted">
          <span className="font-mono text-[12.5px]">{e.code}</span>{e.place ? ` · ${e.place}` : ""} · {e.meta.join(" · ")}
        </span>
        {failed && <span role="alert" className="mt-1 block text-[13.5px] font-semibold text-danger">Ging nicht in einem Tipp. Öffnen und dort abschliessen.</span>}
      </span>
    </>
  );
  const main = "group flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-3 pr-2 text-left transition-colors duration-[120ms] hover:bg-selected md:gap-5";
  return (
    <li data-flip={e.key} className={cx("ar-in border-b border-line", leaving && "ar-leave")}
      style={{ animationDelay: leaving ? undefined : `${Math.min(i, 12) * 18}ms` }}>
      <SwipeRow onDelete={onDelete} label={deleteLabel}>
      <div className={cx("flex items-stretch transition-[background-color,box-shadow] duration-[160ms]", failed && "ar-nudge", current ? "bg-selected shadow-[inset_3px_0_0_var(--ar-ui-primary)]" : "bg-canvas shadow-[inset_0_0_0_var(--ar-ui-primary)]")}>
      {onPick
        ? <button type="button" onClick={onPick} aria-current={current || undefined} className={main}>{body}</button>
        : <Link href={e.href} className={main}>{body}</Link>}
      {e.quick ? (
        <button type="button" onClick={onDone} disabled={busy || leaving} aria-label={`${e.title}: erledigt`}
          className={cx("my-2 mr-2 inline-flex shrink-0 items-center gap-1.5 self-center rounded-full border px-3.5 py-2 text-[13.5px] font-semibold transition-[background-color,border-color,color,transform] duration-[160ms] active:scale-95",
            leaving ? "border-primary bg-primary text-on-primary" : busy ? "border-primary" : "border-control hover:border-primary hover:bg-primary hover:text-on-primary")}>
          {busy ? <Ring /> : leaving ? <Tick /> : <Icon name="check" size={16} />}<span className="hidden sm:inline">Erledigt</span>
        </button>
      ) : !onPick ? (
        <Link href={e.href} className="my-2 mr-2 hidden shrink-0 items-center gap-1 self-center rounded-full px-3 py-2 text-[13.5px] font-semibold text-muted hover:bg-selected hover:text-ink sm:inline-flex">
          {e.action}<Icon name="chevron-right" size={16} />
        </Link>
      ) : null}
      </div>
      </SwipeRow>
    </li>
  );
}
