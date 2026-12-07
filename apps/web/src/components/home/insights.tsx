"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { can, type ControlPlan, type Location, type WorkOrder } from "@a-real/domain";
import type { WeatherAlert } from "@a-real/data";
import { useApp } from "@/lib/app";
import type { Insight } from "@/lib/insights";
import { isTerminal } from "@/components/order-row";
import { SkyGlyph } from "@/components/home/wetter";
import { cx, Icon, type IconName } from "@/components/ui";
import { Reveal, Ring } from "@/components/motion";

const ICON: Record<Exclude<Insight["kind"], "weather">, IconName> = { danger: "alert", overdue: "clock", event: "calendar", issue: "message", stock: "inventory" };
const SKY = { snow: "snow", frost: "snow", storm: "cloudy", heat: "clear", heavyRain: "rain", thunder: "thunder" } as const;

/**
 * «Heute wichtig» (ADR 0040): eine einzige Tafel mit allen Hinweisen, eine Zeile pro Hinweis.
 * Ab Desktop steht sie links neben dem Areal und gehört zur selben Fläche; am Handy unter dem Titel, dort mit «weitere» ab vier.
 * Wetterhinweise bringen ihre Arbeit mit: Winterdienst starten, zum Auftrag oder einen Auftrag anlegen.
 */
export function Insights({ items, orders, plans, locations, limit, className }: { items: Insight[]; orders: WorkOrder[]; plans: ControlPlan[]; locations: Location[]; /** Handy: so viele stehen da, der Rest klappt auf. */ limit?: number; className?: string }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className={cx("flex items-center gap-2.5 text-[14.5px] text-stage-muted", className)}><span className="h-1.5 w-1.5 rounded-full bg-mint" aria-hidden />Heute nichts Dringendes.</p>;
  const top = limit ? items.slice(0, limit) : items, rest = limit ? items.slice(limit) : [];
  const row = (i: Insight, n: number) => <li key={i.key} className="ar-in border-t border-stage-line/70 first:border-t-0" style={{ animationDelay: `${n * 45}ms` }}><Row i={i} orders={orders} plans={plans} locations={locations} /></li>;
  return (
    <section aria-labelledby="wichtig-h" className={cx("overflow-hidden rounded-lg border border-stage-line bg-stage-2/40 backdrop-blur-[2px]", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pb-1.5 pt-3">
        <h2 id="wichtig-h" className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-stage-dim">Heute wichtig</h2>
        <span className="tnum text-[12.5px] text-stage-dim" aria-hidden>{items.length}</span>
      </div>
      <ul>{top.map(row)}</ul>
      {all && rest.length > 0 && <Reveal><ul className="border-t border-stage-line/70">{rest.map(row)}</ul></Reveal>}
      {rest.length > 0 && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="flex min-h-11 w-full items-center justify-center gap-1 border-t border-stage-line/70 text-[12.5px] font-semibold text-stage-muted transition-colors hover:bg-stage-2 hover:text-stage-text">
          {all ? "Weniger" : `${rest.length} ${rest.length === 1 ? "weiterer" : "weitere"}`}<Icon name="chevron-right" size={16} className={cx("transition-transform duration-[240ms] ease-[var(--ar-easing)]", all ? "-rotate-90" : "rotate-90")} />
        </button>
      )}
    </section>
  );
}

function Row({ i, orders, plans, locations }: { i: Insight; orders: WorkOrder[]; plans: ControlPlan[]; locations: Location[] }) {
  // Rot bleibt der Gefahr vorbehalten; Wetter und Überfälliges tragen Mint, alles andere bleibt still
  const badge = (
    <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full", i.kind === "danger" ? "bg-hazard text-[#0A2724]" : i.tone === "info" ? "text-stage-muted" : "text-mint")}>
      {i.kind === "weather" && i.alert ? <SkyGlyph sky={SKY[i.alert.kind]} size={20} /> : <Icon name={ICON[i.kind as keyof typeof ICON]} size={20} />}
    </span>
  );
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[14.5px] font-semibold leading-snug text-stage-text">{i.title}</span>
      <span className="block truncate text-[12.5px] leading-snug text-stage-muted" title={i.detail}>{i.detail}</span>
    </span>
  );
  const box = "group flex min-h-14 w-full items-center gap-2.5 px-3 py-2 text-left";
  if (i.kind === "weather" && i.alert) return <WeatherCard a={i.alert} orders={orders} plans={plans} locations={locations} render={(action) => <div className={box}>{badge}{text}{action}</div>} />;
  return (
    <Link href={i.href ?? "/offen"} className={cx(box, "transition-colors duration-[160ms] hover:bg-stage-2/70")}>
      {badge}{text}<Icon name="chevron-right" size={16} className="shrink-0 text-stage-dim transition-transform duration-[120ms] group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Wetter bringt die Arbeit mit (wie bisher der Wetterhinweis): Checkliste, bestehender Auftrag oder ein Auftrag in einem Tipp. */
function WeatherCard({ a, orders, plans, locations, render }: { a: WeatherAlert; orders: WorkOrder[]; plans: ControlPlan[]; locations: Location[]; render(action: ReactNode): ReactNode }) {
  const { repo, me, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const title = `${a.kind === "snow" || a.kind === "frost" ? "Winterdienst" : a.title.replace(/^(Heute|Morgen|Übermorgen) /, "")} ${new Date(`${a.date}T12:00:00`).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" })}`;
  const existing = orders.find((o) => o.title === title && !isTerminal(o));
  const winter = can(me.role, "control.run") && (a.kind === "snow" || a.kind === "frost") ? plans.find((p) => p.kind === "winter" && p.active) : undefined;
  const target = locations.find((l) => l.type === "zone" && !l.archivedAt) ?? locations.find((l) => l.type === "site" && !l.archivedAt);
  const pill = "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold transition-[background-color,transform] duration-[160ms] active:scale-95";
  const create = async () => {
    if (!target || busy) return;
    setBusy(true);
    // Fällig um 06:00 Ortszeit am betroffenen Tag (bei «heute» sofort)
    const due = a.dayIndex === 0 ? new Date() : new Date(`${a.date}T06:00:00`);
    const res = await repo.createOrder({ title, locationId: target.id, assetId: null, priority: a.severity === "danger" ? "critical" : "high", ownerId: null, dueAt: due.toISOString() }, me);
    setBusy(false);
    if (res.ok) refresh();
  };
  // Eine Lime-Aktion (Audit 1.18, Nr. 7): starten nur, was heute ansteht; Morgen und Übermorgen sind Hinweise
  const action = winter && a.dayIndex === 0 ? <Link href={`/kontrollen/durchfuehren?id=${winter.id}`} className={cx(pill, "bg-lime text-[#0A2724] hover:bg-lime-hover")}>Starten</Link>
    : existing ? <Link href={`/auftraege/detail?id=${existing.id}`} className={cx(pill, "border border-stage-line text-stage-text hover:bg-stage-2")}>Zum Auftrag</Link>
      : winter ? null
      : can(me.role, "issue.triage") && target ? <button type="button" onClick={() => void create()} title={`Auftrag «${title}» anlegen`} className={cx(pill, "border border-stage-line text-stage-text hover:bg-stage-2")}>{busy ? <Ring /> : <Icon name="plus" size={16} />}Auftrag</button>
        : null;
  return <>{render(action)}</>;
}
