"use client";
import Link from "next/link";
import { can, scheduleLabel, type ControlPlan, type Issue, type Location } from "@a-real/domain";
import { useApp } from "@/lib/app";
import type { OpenEntry } from "@/lib/open";
import { OrderDetail, type Finished } from "@/components/order-detail";
import { IssueCard, isInbox } from "@/components/issues";
import { cx, Empty, Icon, LinkButton } from "@/components/ui";

/**
 * Rechte Spalte auf «Offen» ab Tablet (ADR 0029): was links gewählt ist, ohne Seitenwechsel.
 * Auftrag mit allen Schritten, Meldung zum Sichten, wiederkehrende Arbeit und Nachbestellen kurz mit der nächsten Handlung.
 */
export function OpenDetail({ entry, issues, plans, locations, onDone, onQuick, onFinished, busy }: {
  entry: OpenEntry | undefined; issues: Issue[]; plans: ControlPlan[]; locations: Location[];
  onDone(): void; onQuick(e: OpenEntry): void; onFinished?(f: Finished): void; busy: boolean;
}) {
  const { me } = useApp();
  if (!entry) return <Empty title="Nichts gewählt" shape="03-steps">Links eine Zeile antippen.</Empty>;
  if (entry.kind === "order") return <div key={entry.key} className="ar-in rounded-lg bg-surface p-4 lg:p-6"><OrderDetail key={entry.id} id={entry.id} embedded onFinished={onFinished} /></div>;
  if (entry.kind === "issue") {
    const issue = issues.find((i) => i.id === entry.id);
    if (!issue) return null;
    return <ul key={entry.key} className="ar-in"><IssueCard issue={issue} locations={locations} triage={can(me.role, "issue.triage") && isInbox(issue)} open onDone={onDone} /></ul>;
  }
  if (entry.kind === "plan") {
    const p = plans.find((x) => x.id === entry.id);
    const checklist = !!p && p.items.length > 0;
    return (
      <div key={entry.key} className="ar-in rounded-lg bg-surface p-5 lg:p-7">
        <p className="font-mono text-[12.5px] text-muted">{entry.code}{entry.place ? ` · ${entry.place}` : ""}</p>
        <h2 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.015em]">{entry.title}</h2>
        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[14.5px]">
          <dt className="text-muted">Fällig</dt><dd className={cx("flex items-center gap-2", entry.late && "font-semibold")}>{entry.late && <span className="h-2 w-2 rounded-full bg-late" aria-hidden />}{entry.when ?? "–"}</dd>
          {p && <><dt className="text-muted">Rhythmus</dt><dd>{scheduleLabel(p.schedule, p.intervalDays)}</dd></>}
          {checklist && <><dt className="text-muted">Checkliste</dt><dd>{p!.items.length} Punkte</dd></>}
          <dt className="text-muted">Wer</dt><dd>{entry.meta[entry.meta.length - 1]}</dd>
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          {entry.quick
            ? <button type="button" disabled={busy} onClick={() => onQuick(entry)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-[14.5px] font-semibold text-on-primary transition-transform active:scale-95"><Icon name="check" size={20} />Erledigt</button>
            : <LinkButton href={entry.href} variant="primary"><Icon name="checklist" size={20} />Checkliste starten</LinkButton>}
          <LinkButton href={`/wiederkehrend/detail?id=${entry.id}`} variant="quiet">Rhythmus und Verlauf<Icon name="chevron-right" size={16} /></LinkButton>
        </div>
      </div>
    );
  }
  return (
    <div key={entry.key} className="ar-in rounded-lg bg-surface p-5 lg:p-7">
      <p className="font-mono text-[12.5px] text-muted">{entry.code}{entry.place ? ` · ${entry.place}` : ""}</p>
      <h2 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.015em]">{entry.title}</h2>
      <p className="mt-2 text-[14.5px] text-muted">{entry.meta.join(" · ")}</p>
      <div className="mt-6"><LinkButton href="/lager" variant="primary"><Icon name="equipment" size={20} />Im Lager nachbestellen</LinkButton></div>
      <p className="mt-6 text-[13.5px] text-muted"><Link href="/lager" className="underline underline-offset-4">Ganzes Lager</Link></p>
    </div>
  );
}
