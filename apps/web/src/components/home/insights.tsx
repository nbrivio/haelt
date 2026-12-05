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
 * «Heute wichtig» (ADR 0040): eine Box direkt unter dem Titel von Start. Drei Hinweise stehen da, der Rest klappt auf.
 * Wetterhinweise bringen ihre Arbeit mit: Winterdienst starten, zum Auftrag oder einen Auftrag anlegen.
 */
export function Insights({ items, orders, plans, locations }: { items: Insight[]; orders: WorkOrder[]; plans: ControlPlan[]; locations: Location[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className="mt-5 flex items-center gap-2.5 text-[14.5px] text-stage-muted"><span className="h-1.5 w-1.5 rounded-full bg-mint" aria-hidden />Heute nichts Dringendes.</p>;
  const top = items.slice(0, 3), rest = items.slice(3);
  const grid = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3";
  const card = (i: Insight, n: number) => <li key={i.key} className="ar-in min-w-0" style={{ animationDelay: `${n * 50}ms` }}><Card i={i} orders={orders} plans={plans} locations={locations} /></li>;
  return (
    <section aria-labelledby="wichtig-h" className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="wichtig-h" className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-stage-dim">Heute wichtig</h2>
        {rest.length > 0 && (
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-[12.5px] font-semibold text-stage-muted transition-colors hover:text-stage-text">
            {all ? "Weniger" : `${rest.length} ${rest.length === 1 ? "weiterer" : "weitere"}`}<Icon name="chevron-right" size={16} className={cx("transition-transform duration-[240ms] ease-[var(--ar-easing)]", all ? "-rotate-90" : "rotate-90")} />
          </button>
        )}
      </div>
      <ul className={grid}>{top.map(card)}</ul>
      {all && rest.length > 0 && <Reveal><ul className={cx(grid, "mt-2")}>{rest.map(card)}</ul></Reveal>}
    </section>
  );
}

function Card({ i, orders, plans, locations }: { i: Insight; orders: WorkOrder[]; plans: ControlPlan[]; locations: Location[] }) {
  const badge = (
    <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", i.kind === "danger" ? "bg-hazard text-[#0A2724]" : i.tone === "info" ? "border border-stage-line text-stage-muted" : "bg-mint/15 text-mint")}>
      {i.kind === "weather" && i.alert ? <SkyGlyph sky={SKY[i.alert.kind]} size={22} /> : <Icon name={ICON[i.kind as keyof typeof ICON]} size={20} />}
    </span>
  );
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[15px] font-semibold text-stage-text">{i.title}</span>
      <span className="line-clamp-2 text-[13px] leading-snug text-stage-muted">{i.detail}</span>
    </span>
  );
  const box = "group flex min-h-[4.25rem] w-full items-center gap-3 rounded-lg border bg-stage-2/45 px-3.5 py-2.5 text-left transition-[background-color,border-color,transform] duration-[160ms] ease-[var(--ar-easing)] hover:bg-stage-2 active:scale-[0.99]";
  // Rot bleibt der Gefahr vorbehalten; gefährliches Wetter bekommt nur den Rand
  const edge = i.kind === "danger" ? "border-hazard/70" : i.tone === "danger" ? "border-mint/45" : "border-stage-line";
  const arrow = <Icon name="chevron-right" size={16} className="shrink-0 text-stage-dim transition-transform duration-[120ms] group-hover:translate-x-0.5" />;
  if (i.kind === "weather" && i.alert) return <WeatherCard a={i.alert} orders={orders} plans={plans} locations={locations} render={(action) => <div className={cx(box, edge, "hover:bg-stage-2/45 active:scale-100")}>{badge}{text}{action}</div>} />;
  return <Link href={i.href ?? "/offen"} className={cx(box, edge)}>{badge}{text}{arrow}</Link>;
}

/** Wetter bringt die Arbeit mit (wie bisher der Wetterhinweis): Checkliste, bestehender Auftrag oder ein Auftrag in einem Tipp. */
function WeatherCard({ a, orders, plans, locations, render }: { a: WeatherAlert; orders: WorkOrder[]; plans: ControlPlan[]; locations: Location[]; render(action: ReactNode): ReactNode }) {
  const { repo, me, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const title = `${a.kind === "snow" || a.kind === "frost" ? "Winterdienst" : a.title.replace(/^(Heute|Morgen|Übermorgen) /, "")} ${new Date(`${a.date}T12:00:00`).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" })}`;
  const existing = orders.find((o) => o.title === title && !isTerminal(o));
  const winter = can(me.role, "control.run") && (a.kind === "snow" || a.kind === "frost") ? plans.find((p) => p.kind === "winter" && p.active) : undefined;
  const target = locations.find((l) => l.type === "zone" && !l.archivedAt) ?? locations.find((l) => l.type === "site" && !l.archivedAt);
  const pill = "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-[background-color,transform] duration-[160ms] active:scale-95";
  const create = async () => {
    if (!target || busy) return;
    setBusy(true);
    // Fällig um 06:00 Ortszeit am betroffenen Tag (bei «heute» sofort)
    const due = a.dayIndex === 0 ? new Date() : new Date(`${a.date}T06:00:00`);
    const res = await repo.createOrder({ title, locationId: target.id, assetId: null, priority: a.severity === "danger" ? "critical" : "high", ownerId: null, dueAt: due.toISOString() }, me);
    setBusy(false);
    if (res.ok) refresh();
  };
  const action = winter ? <Link href={`/kontrollen/durchfuehren?id=${winter.id}`} className={cx(pill, "bg-lime text-[#0A2724] hover:bg-lime-hover")}>Starten<Icon name="arrow-right" size={16} /></Link>
    : existing ? <Link href={`/auftraege/detail?id=${existing.id}`} className={cx(pill, "border border-stage-line text-stage-text hover:bg-stage-2")}>Zum Auftrag</Link>
      : can(me.role, "issue.triage") && target ? <button type="button" onClick={() => void create()} title={`Auftrag «${title}» anlegen`} className={cx(pill, "border border-stage-line text-stage-text hover:bg-stage-2")}>{busy ? <Ring /> : <Icon name="plus" size={16} />}Auftrag</button>
        : null;
  return <>{render(action)}</>;
}
