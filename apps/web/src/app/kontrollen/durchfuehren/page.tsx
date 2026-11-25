"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { can, intervalLabel, type ControlResultValue, type WorkOrder } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, locationCode, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { PhotoField } from "@/components/photo-field";
import { BackLink, Button, cx, Empty, Field, Icon, inputCls, LinkButton, Loading, Notice } from "@/components/ui";

type Answer = { result: ControlResultValue; note: string };
const draftKey = (id: string) => `a-real.kontrolle.${id}`;

/**
 * Kontrolle vor Ort: ein Prüfpunkt pro Schritt, grosse Antworten, Mangel mit Beschreibung und Foto.
 * Am Ende eine Übersicht; erst «Abschliessen» schreibt den Durchgang und legt Aufträge an.
 * Antworten (ohne Fotos) überstehen Neuladen.
 */
function Run() {
  const id = useSearchParams().get("id") ?? "";
  const { repo, me, refresh } = useApp();
  const data = useData(async (r) => ({ plan: await r.controlPlan(id), locations: await r.locations() }), [id]);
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

  if (!data) return <Loading />;
  const { plan, locations } = data;
  if (!plan) return <Empty title="Kontrolle nicht gefunden" action={<BackLink href="/kontrollen">Zu den Kontrollen</BackLink>}>Sie wurde vielleicht entfernt.</Empty>;
  if (!can(me.role, "control.run")) return <Empty title="Kontrollen führt die Hauswartung durch" action={<LinkButton href="/meldungen/neu" variant="primary">Etwas melden</LinkButton>}>Wenn dir etwas auffällt, melde es.</Empty>;

  const items = plan.items;
  const firstOpen = items.findIndex((it) => !answers[it.id] || (answers[it.id]!.result === "defect" && !answers[it.id]!.note.trim()));
  const current = step ?? (firstOpen === -1 ? items.length : firstOpen);
  const answered = items.filter((it) => answers[it.id]).length;
  const defects = items.filter((it) => answers[it.id]?.result === "defect");
  const place = `${locationCode(plan.locationId, locations)} · ${locationPath(plan.locationId, locations)}`;

  const set = (itemId: string, a: Answer) => setAnswers((x) => ({ ...x, [itemId]: a }));
  const go = (n: number) => { setStep(Math.max(0, Math.min(items.length, n))); window.scrollTo({ top: 0 }); };

  if (done) {
    return (
      <div className="max-w-xl motion-safe:animate-[ar-rise_320ms_cubic-bezier(0.2,0,0,1)]">
        <div className="mb-5 grid h-14 w-14 place-items-center rounded-full bg-growth text-ground"><Icon name="check" /></div>
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] md:text-[32px]">Kontrolle abgeschlossen</h1>
        <p className="mt-1 text-[15px] text-muted">{plan.name} · nächste {fmtDateTime(done.nextDueAt)}</p>
        {done.orders.length > 0 ? (
          <div className="mt-6 overflow-hidden rounded-lg border border-line bg-surface">
            <p className="px-4 pb-2 pt-4 text-[13px] font-semibold">{done.orders.length} {done.orders.length === 1 ? "Auftrag" : "Aufträge"} angelegt</p>
            <ul>{done.orders.map((o) => (
              <li key={o.id} className="border-t border-line">
                <Link href={`/auftraege/detail?id=${o.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-selected">
                  {o.priority === "critical" && <Icon name="alert" size={20} className="text-danger" />}
                  <span className="min-w-0 flex-1 truncate font-semibold">{o.title}</span>
                  <Icon name="chevron-right" size={20} className="text-muted" />
                </Link>
              </li>
            ))}</ul>
          </div>
        ) : <Notice>Ohne Mangel. Der Durchgang steht in der Historie.</Notice>}
        <div className="mt-6 flex flex-wrap gap-2">
          <LinkButton href="/kontrollen" variant="primary">Zu den Kontrollen</LinkButton>
          <LinkButton href="/" variant="quiet">Zum Areal</LinkButton>
        </div>
      </div>
    );
  }

  const finish = async () => {
    setBusy(true); setError(null);
    try {
      const results = await Promise.all(items.map(async (it) => ({
        itemId: it.id, result: answers[it.id]!.result, note: answers[it.id]!.note || null,
        photos: answers[it.id]!.result === "defect" ? await Promise.all((photos[it.id] ?? []).map((f) => preparePhoto(f))) : [],
      })));
      const res = await repo.completeControl(plan.id, plan.version, results, me);
      if (!res.ok) { setError(res.message ?? "Die Kontrolle konnte nicht gespeichert werden."); return; }
      sessionStorage.removeItem(draftKey(id));
      setDone({ orders: res.value.orders, nextDueAt: (await repo.controlPlan(plan.id))?.nextDueAt ?? plan.nextDueAt });
      refresh();
    } catch {
      setError("Ein Foto liess sich nicht verarbeiten. Entferne es oder wähle ein anderes.");
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-xl">
      <BackLink href="/kontrollen">Kontrollen</BackLink>
      <header className="mb-4">
        <p className="text-[13px] font-medium text-muted"><span className="font-mono">{place}</span> · {intervalLabel(plan.intervalDays)}</p>
        <h1 className="text-[24px] font-bold leading-tight tracking-[-0.025em] md:text-[30px]">{plan.name}</h1>
        {/* Fortschritt: ein Segment pro Prüfpunkt, antippbar */}
        <ol className="mt-3 flex gap-1" aria-label={`${answered} von ${items.length} Prüfpunkten beantwortet`}>
          {items.map((it, n) => {
            const a = answers[it.id];
            return (
              <li key={it.id} className="flex-1">
                <button type="button" onClick={() => go(n)} aria-label={`Prüfpunkt ${n + 1}${a ? `, ${a.result === "ok" ? "in Ordnung" : a.result === "defect" ? "Mangel" : "trifft nicht zu"}` : ""}`}
                  className={cx("block h-2.5 w-full rounded-full transition-colors duration-[200ms]",
                    n === current ? "bg-ink" : a?.result === "defect" ? "bg-danger" : a ? "bg-growth" : "bg-surface-2")} />
              </li>
            );
          })}
        </ol>
        <p className="mt-1.5 text-[13px] text-muted tnum">{current < items.length ? `Punkt ${current + 1} von ${items.length}` : "Übersicht"}</p>
      </header>

      {current < items.length ? (() => {
        const it = items[current]!;
        const a = answers[it.id];
        const choose = (result: ControlResultValue) => {
          set(it.id, { result, note: result === "defect" ? a?.note ?? "" : "" });
          // Beim Mangel auf diesem Punkt bleiben, bis die Beschreibung steht
          if (result === "defect") setStep(current); else go(current + 1);
        };
        return (
          <section key={it.id} className="rounded-lg bg-surface p-4 md:p-6 motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
            {it.critical && <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#fbeeee] dark:bg-[#3a2222] px-2.5 py-1 text-[12px] font-semibold text-danger"><Icon name="alert" size={16} />sicherheitsrelevant</p>}
            <h2 className="text-[20px] font-semibold leading-snug tracking-[-0.01em] md:text-[22px]">{it.text}</h2>
            {it.hint && <p className="mt-1 text-[15px] text-muted">{it.hint}</p>}
            <div className="mt-5 grid gap-2">
              <button type="button" onClick={() => choose("ok")} aria-pressed={a?.result === "ok"}
                className={cx("flex min-h-16 items-center gap-3 rounded-full px-5 text-[17px] font-semibold transition-colors duration-[120ms]", a?.result === "ok" ? "bg-ground text-growth" : "bg-growth text-ground hover:bg-[#d4e87a]")}>
                <Icon name="check" />In Ordnung
              </button>
              <button type="button" onClick={() => choose("defect")} aria-pressed={a?.result === "defect"}
                className={cx("flex min-h-16 items-center gap-3 rounded-full border-2 px-5 text-[17px] font-semibold transition-colors duration-[120ms]", a?.result === "defect" ? "border-danger bg-danger text-white dark:text-[#161B19]" : "border-danger bg-surface text-danger hover:bg-[#fbeeee] dark:hover:bg-[#3a2222]")}>
                <Icon name="alert" />Mangel
              </button>
              <button type="button" onClick={() => choose("na")} aria-pressed={a?.result === "na"}
                className={cx("flex min-h-12 items-center gap-3 rounded-full px-5 text-[15px] font-semibold", a?.result === "na" ? "bg-surface-2" : "text-muted hover:bg-selected")}>
                Trifft hier nicht zu
              </button>
            </div>
            {a?.result === "defect" && (
              <div className="mt-5 border-t border-line pt-5 motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
                <Field label="Was ist der Mangel?" hint={it.critical ? "Wird ein kritischer Auftrag: Abschluss nur mit Foto und zweiter Person." : "Wird ein Auftrag mit Priorität «Hoch»."}>
                  <textarea className={inputCls} rows={2} value={a.note} onChange={(e) => set(it.id, { result: "defect", note: e.target.value })} placeholder="z. B. Netz am Kletterturm eingerissen" />
                </Field>
                <PhotoField files={photos[it.id] ?? []} onChange={(f) => setPhotos((x) => ({ ...x, [it.id]: f }))} />
                <Button variant="primary" disabled={!a.note.trim()} onClick={() => go(current + 1)} className="w-full sm:w-auto">Weiter<Icon name="arrow-right" size={20} /></Button>
              </div>
            )}
            {current > 0 && <button type="button" onClick={() => go(current - 1)} className="mt-4 inline-flex min-h-11 items-center gap-1 text-[14px] font-medium text-muted hover:text-ink"><Icon name="arrow-right" size={16} className="rotate-180" />Vorheriger Punkt</button>}
          </section>
        );
      })() : (
        <section className="rounded-lg bg-surface p-4 md:p-6">
          <h2 className="text-[20px] font-semibold">Übersicht</h2>
          <p className="mt-1 text-[15px] text-muted">{defects.length ? `${defects.length} ${defects.length === 1 ? "Mangel wird zum Auftrag" : "Mängel werden zu Aufträgen"}.` : "Alles in Ordnung."} Tippe auf einen Punkt, um ihn zu ändern.</p>
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-md border border-line">
            {items.map((it, n) => {
              const a = answers[it.id];
              return (
                <li key={it.id}>
                  <button type="button" onClick={() => go(n)} className="flex min-h-12 w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-selected">
                    <Icon name={a?.result === "defect" ? "alert" : a?.result === "ok" ? "check" : "close"} size={20} className={cx("mt-0.5", a?.result === "defect" ? "text-danger" : a?.result === "ok" ? "text-success" : "text-muted")} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px]">{it.text}</span>
                      {a?.result === "defect" && <span className="block text-[14px] font-medium text-danger">{a.note}{(photos[it.id]?.length ?? 0) > 0 ? ` · ${photos[it.id]!.length} Foto` : ""}</span>}
                      {a?.result === "na" && <span className="block text-[13px] text-muted">trifft nicht zu</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {error && <div className="mt-4"><Notice tone="danger">{error}</Notice></div>}
          <Button variant="primary" disabled={busy || firstOpen !== -1} onClick={() => void finish()} className="mt-5 min-h-14 w-full text-[17px]">
            {busy ? "Wird gespeichert …" : "Kontrolle abschliessen"}
          </Button>
          <p className="mt-2 text-center text-[13px] text-muted">Du bestätigst, die Punkte vor Ort geprüft zu haben.</p>
        </section>
      )}
    </div>
  );
}

export default function RunPage() {
  return <Suspense fallback={<Loading />}><Run /></Suspense>;
}
