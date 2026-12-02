"use client";
import Link from "next/link";
import { useState } from "react";
import { can, type Asset, type Contact, type ControlPlan, type Issue, type Location, type Member, type StockItem, type WorkOrder } from "@a-real/domain";
import type { WeatherAlert } from "@a-real/data";
import { useApp } from "@/lib/app";
import { isTerminal } from "@/components/order-row";
import { cx, Icon } from "@/components/ui";

export interface TodayData { orders: WorkOrder[]; issues: Issue[]; locations: Location[]; assets: Asset[]; members: Member[]; plans: ControlPlan[]; contacts?: Contact[]; stock?: StockItem[] }

/**
 * Wetterhinweis auf «Offen»: Schnee, Glätte, Sturm. Mit Winterdienst direkt zur Checkliste, sonst ein Auftrag in einem Tipp.
 * (Der Rundgang nach Gebäude aus ADR 0014 ist mit ADR 0025 entfallen.)
 */
export function Hint({ alert: a, more = [], data }: { alert: WeatherAlert; more?: WeatherAlert[]; data: TodayData }) {
  const { repo, me, refresh } = useApp();
  const [open, setOpen] = useState(false);
  const title = `${a.kind === "snow" || a.kind === "frost" ? "Winterdienst" : a.title.replace(/^(Heute|Morgen|Übermorgen) /, "")} ${new Date(`${a.date}T12:00:00`).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" })}`;
  const existing = data.orders.find((o) => o.title === title && !isTerminal(o));
  // Mit Winterdienst-Kontrolle: direkt dorthin, mit Nachweis (wann, wer, was gestreut). Sonst wie bisher ein Auftrag.
  const winterPlan = can(me.role, "control.run") ? data.plans.find((p) => p.kind === "winter" && p.active) : undefined;
  const [error, setError] = useState<string | null>(null);
  const target = data.locations.find((l) => l.type === "zone" && !l.archivedAt) ?? data.locations.find((l) => l.type === "site" && !l.archivedAt);
  const create = async () => {
    if (!target) return;
    // Fällig um 06:00 Ortszeit am betroffenen Tag (bei «heute» sofort)
    const due = a.dayIndex === 0 ? new Date() : new Date(`${a.date}T06:00:00`);
    const res = await repo.createOrder({ title, locationId: target.id, assetId: null, priority: a.severity === "danger" ? "critical" : "high", ownerId: null, dueAt: due.toISOString() }, me);
    if (res.ok) refresh(); else setError(res.message ?? "Nicht angelegt.");
  };
  const danger = a.severity === "danger";
  return (
    <div className="text-[14.5px] text-stage-muted">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-11 w-full items-center gap-3 text-left">
        <span className={cx("h-2 w-2 shrink-0 rounded-full", danger ? "bg-hazard" : "bg-mint")} aria-hidden />
        <span className="min-w-0 flex-1 truncate"><span className="text-stage-text">{a.title}</span> · {existing ? "Auftrag angelegt" : a.suggestion}{more.length ? ` · +${more.length}` : ""}</span>
        <Icon name="chevron-right" size={16} className={cx("shrink-0 transition-transform duration-[240ms] ease-[var(--ar-easing)]", open && "rotate-90")} />
      </button>
      {/* Auf- und zuklappen mit Höhe (ADR 0032), Inhalt bleibt im Dokument, aber unerreichbar, solange zu */}
      <div className={cx("grid transition-[grid-template-rows,opacity] duration-[260ms] ease-[var(--ar-easing)]", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")} inert={!open}>
      <div className="min-h-0 overflow-hidden">
        <div className="pb-3 pl-5">
          <p>{a.detail}. {a.suggestion}.</p>
          {(a.kind === "snow" || a.kind === "frost") && winterPlan ? (
            <Link href={`/kontrollen/durchfuehren?id=${winterPlan.id}`} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-lime px-4 font-semibold text-[#0A2724]">
              Winterdienst starten<Icon name="arrow-right" size={16} />
            </Link>
          ) : existing ? (
            <Link href={`/auftraege/detail?id=${existing.id}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-stage-text underline underline-offset-4">Zum Auftrag<Icon name="arrow-right" size={16} /></Link>
          ) : can(me.role, "issue.triage") && target ? (
            <button type="button" onClick={() => void create()} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 font-semibold text-stage-text hover:bg-stage-2">
              <Icon name="work-order" size={20} />Auftrag «{title}» anlegen
            </button>
          ) : null}
          {error && <p role="alert" className="mt-2 font-semibold text-hazard">{error}</p>}
          {more.length > 0 && (
            <ul className="mt-3 border-t border-stage-line pt-2">
              {more.map((m) => (
                <li key={`${m.kind}-${m.date}`} className="py-1.5"><span className="text-stage-text">{m.title}</span> · {m.suggestion}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
