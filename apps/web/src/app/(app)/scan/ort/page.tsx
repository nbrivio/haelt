"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { can, controlTemplates, type ControlPlan } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtWhen, locationPath } from "@/lib/format";
import { planHref } from "@/components/controls";
import { BackLink, Code, cx, Empty, Icon, LinkButton, listCls, Loading, Notice, Section } from "@/components/ui";
import { Ring, Roll, Tick } from "@/components/motion";

/**
 * Ort nach dem Scannen des Tür-QR (ADR 0038): das Kontrollblatt an der WC-Tür, digital.
 * Ein Tipp hält fest, wer wann gereinigt hat; fehlt etwas, geht es als Meldung an die Hauswartung.
 * Derselbe QR dient Lehrpersonen ohne Konto zum Melden; im Team führt er hierher.
 */
function Place() {
  const { repo, me, members, refresh } = useApp();
  const id = useSearchParams().get("id") ?? "";
  const data = useData(async (r) => ({ locations: await r.locations(), plans: await r.allControlPlans(), runs: await r.controlRuns() }), [id]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [just, setJust] = useState<string | null>(null);
  if (!data) return <Loading />;
  const loc = data.locations.find((l) => l.id === id && !l.archivedAt);
  if (!loc) return <Empty title="Diesen Ort gibt es nicht mehr" shape="01-footprint" action={<LinkButton href="/scan" variant="primary">Nochmals scannen</LinkButton>} />;

  const plans = data.plans.filter((p) => p.active && p.kind === "cleaning" && p.locationId === loc.id);
  const plan: ControlPlan | undefined = plans[0];
  const runs = plan ? data.runs.filter((r) => r.planId === plan.id).slice(0, 6) : [];
  const last = runs[0];
  const today = runs.filter((r) => new Date(r.finishedAt).toDateString() === new Date().toDateString()).length;
  // Eben auf diesem Gerät bestätigt: eine Minute lang steht «Festgehalten», damit niemand doppelt tippt
  const fresh = !!just && last?.id === just;
  const mayClean = can(me.role, "control.clean");
  const mayPlan = can(me.role, "control.plan");
  const who = (actorId: string) => members.find((m) => m.id === actorId)?.displayName ?? "Team";

  const cleaned = async () => {
    if (!plan || busy) return;
    setBusy(true); setError(null);
    const res = await repo.completeControl(plan.id, plan.version, plan.items.map((it) => ({ itemId: it.id, result: "ok" as const, note: null, photos: [] })), me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht festgehalten. Nochmals tippen."); return; }
    navigator.vibrate?.(30);
    setJust(res.value.run.id); refresh();
    window.setTimeout(() => setJust((j) => (j === res.value.run.id ? null : j)), 60_000);
  };
  const switchOn = async () => {
    const tpl = controlTemplates.find((t) => t.key === "reinigung")!;
    setBusy(true); setError(null);
    const first = new Date(); first.setHours(7, 0, 0, 0);
    const res = await repo.createControlPlan({
      name: `Reinigung ${loc.name}`, kind: "cleaning", locationId: loc.id, intervalDays: 1,
      items: tpl.items.map((it, i) => ({ ...it, id: `r${Date.now().toString(36)}${i}` })), firstDueAt: first.toISOString(),
      schedule: { unit: "day", every: 1, monthDay: null, seasonFrom: null, seasonTo: null, workdays: true }, estimateMinutes: tpl.minutes ?? null, ownerId: null, assetId: null,
    }, me);
    setBusy(false);
    if (!res.ok) setError(res.message ?? "Nicht eingerichtet."); else refresh();
  };

  return (
    <div className="max-w-xl">
      <BackLink href="/scan">Scannen</BackLink>
      <header className="mb-6 mt-2">
        <p className="flex items-center gap-3 text-[13.5px] text-muted"><Code>{loc.code}</Code>{locationPath(loc.id, data.locations)}</p>
        <h1 className="mt-3 font-display text-[35px] font-normal leading-none tracking-[-0.03em]">{loc.name}</h1>
      </header>
      {error && <Notice tone="danger">{error}</Notice>}

      {plan ? (
        <>
          <button type="button" onClick={() => void cleaned()} disabled={busy || fresh || !mayClean}
            className={cx("flex min-h-24 w-full items-center gap-4 rounded-lg px-5 text-left transition-[background-color,color,transform] duration-[200ms] ease-[var(--ar-easing)] enabled:active:scale-[0.98]",
              fresh ? "bg-surface-2 text-ink" : "bg-primary text-on-primary disabled:opacity-60")}>
            <span className={cx("grid h-14 w-14 shrink-0 place-items-center rounded-full", fresh ? "bg-primary text-on-primary" : "bg-on-primary/15")}>
              {busy ? <Ring size={20} /> : fresh ? <Tick key={just ?? "ok"} size={30} /> : <Icon name="cleaning" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[24px] leading-tight tracking-[-0.02em]">{fresh ? "Festgehalten" : "Gereinigt"}</span>
              <span className="block text-[13.5px] opacity-80">{fresh ? `${fmtWhen(last!.finishedAt)} · ${who(last!.actorId)}` : plan.items.map((i) => i.text.split(",")[0]).slice(0, 3).join(" · ")}</span>
            </span>
          </button>
          {!mayClean && <p className="mt-2 text-[13.5px] text-muted">Bestätigen kann das Team der Hauswartung und der Reinigung.</p>}
          <LinkButton href={`/meldungen/neu?ort=${loc.id}`} variant="secondary" className="mt-3 w-full justify-center"><Icon name="alert" size={20} />Etwas fehlt oder ist defekt</LinkButton>

          <div className="mt-9" />
          <Section title="Zuletzt gereinigt" aside={<span>heute <Roll value={today} className="tnum font-semibold text-ink" /> ×</span>}>
            {runs.length === 0 ? <p className="px-3 text-[14.5px] text-muted">Noch nichts festgehalten.</p> : (
              <ul className={listCls}>
                {runs.map((r) => (
                  <li key={r.id} className={cx("flex items-center gap-3 px-3 py-3", r.id === just && "ar-in")}>
                    <Icon name="check" size={20} className="text-success" />
                    <span className="tnum min-w-0 flex-1 font-medium">{fmtWhen(r.finishedAt)}</span>
                    <span className="shrink-0 text-[13.5px] text-muted">{who(r.actorId)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Link href={planHref(plan)} className="text-[13.5px] font-semibold underline underline-offset-4">Ganzer Nachweis</Link>
        </>
      ) : (
        <>
          <Notice>Für diesen Ort ist kein Reinigungsnachweis eingeschaltet.{!mayPlan && " Die Leitung schaltet ihn ein."}</Notice>
          <div className="flex flex-wrap gap-2">
            {mayPlan && <button type="button" onClick={() => void switchOn()} disabled={busy} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-[14.5px] font-semibold text-on-primary transition-transform duration-[160ms] active:scale-95 disabled:opacity-60">{busy ? <Ring size={20} /> : <Icon name="cleaning" size={20} />}Reinigungsnachweis einschalten</button>}
            <LinkButton href={`/meldungen/neu?ort=${loc.id}`} variant="secondary"><Icon name="alert" size={20} />Etwas melden</LinkButton>
          </div>
        </>
      )}
      <p className="mt-8 flex flex-wrap gap-x-5 gap-y-1 text-[13.5px]">
        <Link href={`/inventar?ort=${loc.id}`} className="font-semibold underline underline-offset-4">Inventar an diesem Ort</Link>
      </p>
    </div>
  );
}

export default function PlacePage() {
  return <Suspense fallback={<Loading />}><Place /></Suspense>;
}
