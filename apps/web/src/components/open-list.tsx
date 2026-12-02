"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ControlPlan, OrderAction, WorkOrder } from "@a-real/domain";
import { useApp } from "@/lib/app";
import type { OpenEntry } from "@/lib/open";
import { cx, Icon } from "@/components/ui";

/** «Erledigt» in einem Tipp (ADR 0025), geteilt von «Offen» und «Start». */
export function useQuickDone(data: { orders: WorkOrder[]; plans: ControlPlan[] } | null | undefined) {
  const { me, repo, refresh } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<{ key: string; title: string; href: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  useEffect(() => { if (!done) return; const t = window.setTimeout(() => setDone(null), 5000); return () => window.clearTimeout(t); }, [done]);
  const quickDone = async (e: OpenEntry) => {
    if (!data) return;
    setBusy(e.key); setFailed(null);
    let ok = false;
    if (e.quick?.kind === "plan") {
      const p = data.plans.find((x) => x.id === e.id);
      ok = !!p && (await repo.completeControl(p.id, p.version, [], me)).ok;
    } else if (e.quick?.kind === "order") {
      let o: WorkOrder | undefined = data.orders.find((x) => x.id === e.id);
      for (const step of e.quick.steps) {
        if (!o) break;
        const action: OrderAction = step === "assign" ? { type: "assign", ownerId: me.id } : step === "start" ? { type: "start" } : { type: "complete", summary: "Erledigt" };
        const r = await repo.transition(o.id, o.version, action, [], me);
        if (!r.ok) { o = undefined; break; }
        o = r.value;
      }
      ok = !!o && o.status === "completed";
    }
    setBusy(null);
    if (!ok) { setFailed(e.key); return; }
    // Erst wegleiten, dann aus der Liste nehmen: man sieht, was passiert ist (ADR 0029)
    setLeaving(e.key);
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => { setDone({ key: e.key, title: e.title, href: e.href }); setLeaving(null); refresh(); }, reduce ? 0 : 320);
  };
  return { busy, failed, done, leaving, quickDone };
}

export function DoneToast({ done }: { done: { title: string; href: string } | null }) {
  if (!done) return null;
  return (
    <div role="status" className="ar-toast fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full bg-stage py-2 pl-5 pr-2 text-[14.5px] text-stage-text shadow-lg md:bottom-8">
      <Icon name="check" size={20} className="ar-pop text-lime" /><span className="truncate">«{done.title}» erledigt</span>
      <Link href={done.href} className="rounded-full px-3 py-2 font-semibold text-lime underline-offset-4 hover:underline">Ansehen</Link>
    </div>
  );
}

/**
 * Eine Zeile: wann links, was und wo in der Mitte, rechts «Erledigt» oder öffnen.
 * Mit onPick (Tablet, Liste und Detail nebeneinander) öffnet ein Tipp das Detail rechts statt einer neuen Seite.
 */
export function OpenRow({ e, busy, failed, onDone, onPick, current = false, leaving = false, i = 0 }: {
  e: OpenEntry; busy: boolean; failed: boolean; onDone(): void; onPick?(): void; current?: boolean; leaving?: boolean; i?: number;
}) {
  const body = (
    <>
      <span className={cx("tnum w-[4.5rem] shrink-0 text-[13.5px] leading-tight md:w-24", e.late ? "font-semibold text-danger" : "text-muted")}>
        {e.danger && <Icon name="alert" size={16} className="mb-0.5 text-danger" />}
        {e.when ?? "–"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold leading-snug">{e.title}</span>
        <span className="mt-0.5 block truncate text-[13.5px] text-muted">
          <span className="font-mono text-[12.5px]">{e.code}</span>{e.place ? ` · ${e.place}` : ""} · {e.meta.join(" · ")}
        </span>
        {failed && <span role="alert" className="mt-1 block text-[13.5px] font-semibold text-danger">Ging nicht in einem Tipp. Öffnen und dort abschliessen.</span>}
      </span>
    </>
  );
  const main = "group flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-3 pr-2 text-left transition-colors duration-[120ms] hover:bg-selected md:gap-5";
  return (
    <li className={cx("ar-in flex items-stretch border-b border-line transition-opacity", busy && "opacity-60", leaving && "ar-leave", current && "bg-selected shadow-[inset_3px_0_0_var(--ar-ui-primary)]")}
      style={{ animationDelay: leaving ? undefined : `${Math.min(i, 12) * 18}ms` }}>
      {onPick
        ? <button type="button" onClick={onPick} aria-current={current || undefined} className={main}>{body}</button>
        : <Link href={e.href} className={main}>{body}</Link>}
      {e.quick ? (
        <button type="button" onClick={onDone} disabled={busy || leaving} aria-label={`${e.title}: erledigt`}
          className={cx("my-2 mr-2 inline-flex shrink-0 items-center gap-1.5 self-center rounded-full border px-3.5 py-2 text-[13.5px] font-semibold transition-[background-color,border-color,color,transform] duration-[160ms] active:scale-95",
            leaving ? "border-primary bg-primary text-on-primary" : "border-control hover:border-primary hover:bg-primary hover:text-on-primary")}>
          <Icon name="check" size={16} className={leaving ? "ar-pop" : undefined} /><span className="hidden sm:inline">{busy ? "…" : "Erledigt"}</span>
        </button>
      ) : !onPick ? (
        <Link href={e.href} className="my-2 mr-2 hidden shrink-0 items-center gap-1 self-center rounded-full px-3 py-2 text-[13.5px] font-semibold text-muted hover:bg-selected hover:text-ink sm:inline-flex">
          {e.action}<Icon name="chevron-right" size={16} />
        </Link>
      ) : null}
    </li>
  );
}
