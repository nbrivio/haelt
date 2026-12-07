"use client";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can, isAbsent, type ControlRun, type WorkOrder } from "@a-real/domain";
import { fmtDate } from "@/lib/format";
import { useApp, useData } from "@/lib/app";
import { useSplit } from "@/lib/media";
import { usePersisted } from "@/lib/persist";
import { buildOpen, GROUPS, groupLabel, type OpenGroup } from "@/lib/open";
import { DoneToast, OpenRow, UndoToast, useDeleteEntry, useQuickDone } from "@/components/open-list";
import { OpenDetail } from "@/components/open-detail";
import { OrderDetail, type Finished } from "@/components/order-detail";
import { cx, Empty, Icon, Loading, Segmented } from "@/components/ui";
import { Action } from "@/components/action";
import { Erfolg, Roll, useFlip } from "@/components/motion";

type Who = "all" | "mine";
type Mode = "offen" | "erledigt";

/**
 * «Offen» (ADR 0025, 0029): die einzige Arbeitsliste. Was ansteht, nach Zeit gruppiert; umschaltbar auf «Erledigt».
 * Ab Tablet Liste und Detail nebeneinander (früher «Aufträge»). ?ort= filtert auf ein Gebäude, ?sel= wählt eine Zeile,
 * ?ansicht=erledigt zeigt das Abgeschlossene.
 */
function Offen() {
  const { me, members } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const split = useSplit();
  const data = useData(async (r) => {
    const [locations, orders, issues, assets, plans, contacts, stock, absences, runs] = await Promise.all([r.locations(), r.orders(), r.issues(), r.assets(), r.controlPlans(), r.contacts(), r.stockItems(), r.absences(), r.controlRuns()]);
    return { locations, orders, issues, assets, plans, contacts, stock, absences, runs };
  });
  const mode: Mode = params.get("ansicht") === "erledigt" ? "erledigt" : "offen";
  const [savedWho, setSavedWho] = usePersisted<Who>("offen.wer", "all");
  // Vom Areal her (?wer=alle) zählt die ganze Arbeit am Ort, auch wenn sonst «Meine» gewählt ist; die Wahl selbst bleibt
  const allForced = params.get("wer") === "alle";
  const who: Who = allForced ? "all" : savedWho;
  const [place, setPlace] = useState<string | null>(params.get("ort"));
  const [danger, setDanger] = useState(false);
  const quick = useQuickDone(data);
  const wipe = useDeleteEntry(data);
  const entries = useMemo(() => (data ? buildOpen({ ...data, members }, me) : []), [data, members, me]);
  const flip = useFlip<HTMLDivElement>();
  // Ab Tablet: abgeschlossen verlässt der Auftrag die Liste. Der Erfolg bleibt rechts stehen, bis die nächste Zeile gewählt wird.
  const [finished, setFinished] = useState<Finished | null>(null);

  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;

  const go = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) if (v === null) q.delete(k); else q.set(k, v);
    const s = q.toString();
    if ("sel" in patch) setFinished(null);
    router.replace(s ? `/offen?${s}` : "/offen", { scroll: false });
  };
  const now = new Date();
  const date = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const covering = data.absences.filter((a) => isAbsent(a, now) && a.deputyId === me.id);
  const away = data.absences.find((a) => isAbsent(a, now) && a.memberId === me.id);
  // Nur Orte mit offener Arbeit als Filter: keine leeren Knöpfe (ADR 0029)
  const tops = data.locations.filter((l) => !l.archivedAt && data.locations.find((p) => p.id === l.parentId)?.type === "site" && (l.id === place || entries.some((e) => e.topId === l.id)))
    .sort((a, b) => a.code.localeCompare(b.code, "de"));
  const lead = can(me.role, "issue.triage");

  const shown = entries.filter((e) => e.key !== quick.done?.key && e.key !== wipe.hidden && (who === "all" || e.mine || e.kind === "issue") && (!place || e.topId === place) && (!danger || e.danger));
  const count = (g: OpenGroup) => entries.filter((e) => e.group === g).length;
  const pending = entries.filter((e) => e.kind !== "issue").length;
  const sel = params.get("sel");
  const picked = split ? shown.find((e) => e.key === sel) ?? shown[0] : undefined;

  const header = (
    <section className="bg-stage px-5 pb-6 pt-3 text-stage-text md:px-10 md:pb-7">
      <div className="mx-auto max-w-6xl">
        <p className="text-[13.5px] capitalize text-stage-dim">{date}</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <h1 className="font-display text-[42px] font-normal leading-none tracking-[-0.035em] md:text-[52px]">Aufgaben</h1>
          <div className="flex flex-wrap items-center gap-2">
            {lead && <Action icon="plus" tone="lime" label="Auftrag erfassen" href="/auftraege/neu" />}
            <Action icon="repeat" tone="stage" label="Wiederkehrend" href="/wiederkehrend" />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Segmented tone="stage" label="Offen oder erledigt" value={mode}
            options={[["offen", <>Offen<Roll value={pending} className="tnum opacity-70" /></>], ["erledigt", "Erledigt"]]}
            hrefFor={(m) => (m === "erledigt" ? "/offen?ansicht=erledigt" : "/offen")} />
          {mode === "offen" && (
            <p className="tnum text-[14.5px] text-stage-muted">
              {count("overdue") > 0 ? <span className="text-stage-text"><Roll value={count("overdue")} /> überfällig</span> : <span key="none" className="ar-in inline-block">nichts überfällig</span>}
              {count("new") > 0 && <> · <Roll value={count("new")} /> neu gemeldet</>}
            </p>
          )}
        </div>
        {(covering.length > 0 || away) && (
          <p className="mt-3 flex items-center gap-2 text-[13.5px] text-stage-muted"><Icon name="users" size={16} />
            {away ? `Du bist abwesend gemeldet bis ${fmtDate(away.endsAt)}. Deine Aufträge hat ${members.find((m) => m.id === away.deputyId)?.displayName ?? "die Vertretung"}.`
              : `Du vertrittst ${covering.map((a) => members.find((m) => m.id === a.memberId)?.displayName).join(" und ")} bis ${fmtDate(covering[0]!.endsAt)}.`}
          </p>
        )}
      </div>
    </section>
  );

  const report = can(me.role, "report.view");
  if (mode === "erledigt") return <>{header}{report && <ReportLink />}<Done orders={data.orders} runs={data.runs} plans={data.plans} locations={data.locations} split={split} sel={sel} onPick={(id) => go({ sel: id })} /></>;

  const list = shown.length === 0 ? (
    entries.length
      ? <Empty art="besen" title="Hier ist alles gefegt">Mit diesen Filtern ist nichts offen. Andere Filter zeigen mehr.</Empty>
      : <Empty art="kaffee" title="Alles erledigt">Zeit für einen Kaffee. Neue Meldungen und fällige Arbeit erscheinen hier von selbst.</Empty>
  ) : GROUPS.map((g) => {
    const rows = shown.filter((e) => e.group === g);
    if (!rows.length) return null;
    return (
      <section key={g} aria-labelledby={`g-${g}`} className="mb-6">
        <h2 id={`g-${g}`} data-flip={`g-${g}`} className={cx("flex items-baseline justify-between px-3 pb-1.5 text-[13.5px] font-semibold uppercase tracking-[0.08em]", g === "now" ? "text-danger" : g === "overdue" ? "text-ink" : "text-muted")}>
          {groupLabel[g]}<Roll value={rows.length} className="tnum font-normal normal-case tracking-normal" />
        </h2>
        <ul className="border-t border-line">
          {rows.map((e, i) => (
            <OpenRow key={e.key} e={e} i={i} busy={quick.busy === e.key} failed={quick.failed === e.key} leaving={quick.leaving === e.key} onDone={() => void quick.quickDone(e)}
              onPick={split ? () => go({ sel: e.key }) : undefined} current={split && picked?.key === e.key}
              onDelete={wipe.deletable(e) ? () => wipe.del(e) : undefined} />
          ))}
        </ul>
      </section>
    );
  });

  return (
    <>
      {header}
      <div className="sticky top-14 z-20 border-b border-line bg-canvas/95 backdrop-blur md:top-16 print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-2.5 md:px-10 [&::-webkit-scrollbar]:hidden">
          <Segmented size="sm" label="Wessen Arbeit" value={who} onChange={(v) => { setSavedWho(v); if (allForced) go({ wer: null }); }} options={[["all", "Alle"], ["mine", "Meine"]]} />
          <span className="h-6 w-px shrink-0 bg-line" aria-hidden />
          <button type="button" aria-pressed={!place} onClick={() => setPlace(null)} className={chip(!place)}>Alle Orte</button>
          {tops.map((t) => (
            <button key={t.id} type="button" aria-pressed={place === t.id} onClick={() => setPlace(place === t.id ? null : t.id)} className={chip(place === t.id)} title={t.name}>
              <span className="font-mono text-[12.5px]">{t.code}</span>
            </button>
          ))}
          <span className="h-6 w-px shrink-0 bg-line" aria-hidden />
          <button type="button" aria-pressed={danger} onClick={() => setDanger(!danger)} className={cx(chip(danger), danger && "!border-danger !bg-danger !text-white")}><Icon name="alert" size={16} />Gefahr</button>
        </div>
      </div>
      {split ? (
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] items-start gap-6 px-4 pb-16 pt-4 md:px-6 lg:px-8 lg:gap-8">
          <div ref={flip} className="relative min-w-0">{list}</div>
          <section aria-label="Gewählt" className="sticky top-[8.5rem] min-w-0 md:max-h-[calc(100dvh-9.5rem)] md:overflow-auto md:overscroll-contain md:pb-10 [scrollbar-width:thin]">
            {finished ? <FinishedPanel f={finished} next={picked?.title} onNext={() => go({ sel: picked?.key ?? null })} /> : (
              <OpenDetail entry={picked} issues={data.issues} plans={data.plans} locations={data.locations} busy={!!quick.busy}
                onQuick={(e) => void quick.quickDone(e)} onDone={() => go({ sel: null })} onFinished={setFinished} />
            )}
          </section>
        </div>
      ) : (
        <div className="mx-auto max-w-4xl px-2 pb-28 pt-4 md:px-6 lg:px-8"><div ref={flip} className="relative">{list}</div></div>
      )}
      {wipe.pending || wipe.failed ? <UndoToast pending={wipe.pending} failed={wipe.failed} onUndo={wipe.undo} /> : <DoneToast done={quick.done} onUndo={quick.undo} />}
    </>
  );
}

/** Rechte Spalte nach dem eigenen Abschluss (ADR 0040, Nachtrag 1.19): derselbe Moment wie auf dem Handy, dann weiter. */
function FinishedPanel({ f, next, onNext }: { f: Finished; next?: string; onNext(): void }) {
  return (
    <div key={f.id} role="status" className="rounded-lg bg-stage p-6 text-stage-text lg:p-8">
      <Erfolg size={56} className="mb-6" />
      <p className="ar-in text-[13.5px] text-stage-muted" style={{ animationDelay: "180ms" }}>{f.review ? "Erledigt, zur Abnahme" : "Erledigt"}</p>
      <h2 className="ar-in mt-1 font-display text-[28px] font-normal leading-[1.08] tracking-[-0.025em]" style={{ animationDelay: "240ms" }}>{f.title}</h2>
      <p className="ar-in mt-3 text-[14.5px] text-stage-muted" style={{ animationDelay: "320ms" }}>{f.review ? "Die Leitung schaut es an." : f.repeat ? "Der nächste Termin ist angelegt." : "Im Verlauf festgehalten."}</p>
      <div className="ar-in mt-7 flex flex-wrap gap-2" style={{ animationDelay: "400ms" }}>
        {next && <button type="button" onClick={onNext} className="inline-flex min-h-12 max-w-full items-center gap-2 rounded-full bg-lime px-5 text-[14.5px] font-semibold text-[#0A2724] transition-transform duration-[160ms] hover:bg-lime-hover active:scale-95"><span className="truncate">Weiter: {next}</span><Icon name="arrow-right" size={20} className="shrink-0" /></button>}
        <Link href={`/auftraege/detail?id=${f.id}`} className="inline-flex min-h-12 items-center rounded-full px-4 text-[14.5px] font-semibold text-stage-text underline-offset-4 hover:underline">Ansehen</Link>
      </div>
    </div>
  );
}

const chip = (on: boolean) => cx("inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors duration-[160ms] active:scale-95", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");

/** Leitung: vom Erledigten direkt zur Auswertung des Monats (Rapport, Winterdienst, Export). */
function ReportLink() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 md:px-6 lg:px-8">
      <Link href="/auswertung" className="ar-in flex min-h-14 items-center gap-3 rounded-lg border border-line bg-surface px-4 transition-colors hover:border-primary">
        <Icon name="report" size={20} className="shrink-0" />
        <span className="min-w-0 flex-1"><span className="block font-semibold">Monat auswerten</span><span className="block truncate text-[13.5px] text-muted">Zahlen, Monatsrapport als PDF, Winterdienst-Nachweis, Export</span></span>
        <Icon name="chevron-right" size={20} className="shrink-0 text-muted" />
      </Link>
    </div>
  );
}

const dayKey = (iso: string) => iso.slice(0, 10);
function dayTitle(key: string, now = new Date()) {
  const d = new Date(`${key}T12:00:00`), t = new Date(now); t.setHours(12, 0, 0, 0);
  const diff = Math.round((t.getTime() - d.getTime()) / 864e5);
  return diff === 0 ? "Heute" : diff === 1 ? "Gestern" : d.toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });
}

/** Erledigt: abgeschlossene Aufträge und Durchgänge wiederkehrender Arbeit, nach Tag. Wer und wann auf einen Blick. */
function Done({ orders, runs, plans, locations, split, sel, onPick }: {
  orders: WorkOrder[]; runs: ControlRun[]; plans: { id: string; name: string }[]; locations: { id: string; code: string; name: string }[];
  split: boolean; sel: string | null; onPick(id: string): void;
}) {
  const { members } = useApp();
  const [limit, setLimit] = useState(40);
  const name = (id: string | null | undefined) => members.find((m) => m.id === id)?.displayName ?? "–";
  const loc = (id: string) => locations.find((l) => l.id === id);
  const items = [
    ...orders.filter((o) => o.status === "completed" || o.status === "cancelled").map((o) => ({
      key: `o-${o.id}`, id: o.id, kind: "order" as const, at: o.updatedAt, title: o.title, locationId: o.locationId,
      who: name(o.ownerId), note: o.status === "cancelled" ? "abgebrochen" : null, href: `/auftraege/detail?id=${o.id}`,
    })),
    ...runs.map((r) => ({
      key: `r-${r.id}`, id: r.planId, kind: "run" as const, at: r.finishedAt, title: plans.find((p) => p.id === r.planId)?.name ?? "Durchgang", locationId: r.locationId,
      who: name(r.actorId), note: r.results.some((x) => x.result === "defect") ? "Mangel gemeldet" : null, href: `/wiederkehrend/detail?id=${r.planId}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const visible = items.slice(0, limit);
  const days = [...new Set(visible.map((x) => dayKey(x.at)))];
  const picked = split ? items.find((x) => x.key === sel) ?? visible.find((x) => x.kind === "order") : undefined;
  if (!items.length) return <div className="mx-auto max-w-4xl px-4 py-14 md:px-10"><Empty art="besen" title="Noch nichts erledigt">Der erste Haken des Tages wartet. Erledigtes steht hier, mit wer und wann.</Empty></div>;
  const listEl = (
    <div className="min-w-0">
      {days.map((d) => (
        <section key={d} className="mb-6">
          <h2 className="px-3 pb-1.5 text-[13.5px] font-semibold uppercase tracking-[0.08em] text-muted">{dayTitle(d)}</h2>
          <ul className="border-t border-line">
            {visible.filter((x) => dayKey(x.at) === d).map((x, i) => {
              const l = loc(x.locationId);
              const inner = (
                <>
                  <span className="tnum w-14 shrink-0 text-[13.5px] text-muted">{new Date(x.at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })}</span>
                  <Icon name={x.kind === "order" ? "work-order" : "repeat"} size={20} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{x.title}</span>
                    <span className="block truncate text-[13.5px] text-muted"><span className="font-mono text-[12.5px]">{l?.code}</span>{l ? ` · ${l.name}` : ""} · {x.who}{x.note ? ` · ${x.note}` : ""}</span>
                  </span>
                </>
              );
              const cls = cx("flex w-full items-center gap-3 py-3 pl-3 pr-3 text-left transition-colors hover:bg-selected", picked?.key === x.key && "bg-selected shadow-[inset_3px_0_0_var(--ar-ui-primary)]");
              return (
                <li key={x.key} className="ar-in border-b border-line" style={{ animationDelay: `${Math.min(i, 12) * 18}ms` }}>
                  {split && x.kind === "order" ? <button type="button" onClick={() => onPick(x.key)} className={cls}>{inner}</button> : <Link href={x.href} className={cls}>{inner}</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {items.length > limit && <button type="button" onClick={() => setLimit(limit + 40)} className="mx-3 min-h-11 rounded-full border border-control px-5 text-[13.5px] font-semibold hover:bg-selected">Ältere zeigen</button>}
    </div>
  );
  if (!split) return <div className="mx-auto max-w-4xl px-2 pb-28 pt-6 md:px-6 lg:px-8">{listEl}</div>;
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] items-start gap-6 px-4 pb-16 pt-6 md:px-6 lg:px-8 lg:gap-8">
      {listEl}
      <section aria-label="Gewählt" className="sticky top-20 min-w-0 md:max-h-[calc(100dvh-6rem)] md:overflow-auto [scrollbar-width:thin]">
        {picked?.kind === "order"
          ? <OrderPanel id={picked.id} />
          : <Empty title="Nichts gewählt" shape="03-steps">Links einen Auftrag antippen.</Empty>}
      </section>
    </div>
  );
}

function OrderPanel({ id }: { id: string }) {
  return <div key={id} className="ar-in rounded-lg bg-surface p-4 lg:p-6"><OrderDetail id={id} embedded /></div>;
}

export default function OffenPage() {
  return <Suspense fallback={<div className="p-4 md:p-8"><Loading /></div>}><Offen /></Suspense>;
}
