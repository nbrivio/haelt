"use client";
import { useState } from "react";
import { actionLabel, dueAtFor, type Contact, type Member, type OrderAction, type StockItem, type WorkOrder } from "@a-real/domain";
import Link from "next/link";
import { primaryAction, prompts } from "@/lib/next";
import { initials } from "./shell";
import { PhotoField } from "./photo-field";
import { Button, cx, Field, Icon, inputCls, Notice, type IconName } from "./ui";

type ActionType = OrderAction["type"];
const icons: Record<ActionType, IconName> = {
  assign: "user", start: "maintenance", block: "alert", unblock: "arrow-right", submit: "inspection",
  complete: "check", approve: "check", reject: "close", reopen: "sync", cancel: "close",
};

/**
 * Nächster Schritt: genau eine Hauptaktion, gross und eindeutig. Weitere Schritte ruhig daneben.
 * Schritte mit Text stellen ihre eigene Frage, statt alles in ein Feld «Notiz» zu schreiben.
 */
export function NextStep({ order, actions, busy, error, members, meId, lead, run, hero = false, contacts = [], stock = [], dayEnd, takeMaterial }: {
  order: WorkOrder; actions: ActionType[]; busy: boolean; error: string | null; members: Member[]; meId: string; lead: boolean;
  run(a: OrderAction, files?: File[]): Promise<boolean>;
  /** Fachfirmen für «Wartet auf Firma», passende zuerst. */
  contacts?: Contact[];
  /** Verbrauchsmaterial für «Was hast du gebraucht?» (freiwillig). */
  stock?: StockItem[];
  dayEnd?: string | null;
  takeMaterial?(used: { itemId: string; amount: number }[]): Promise<void>;
  /** «Heute»: Starten und Übernehmen stehen schon oben auf der Fläche. */
  hero?: boolean;
}) {
  const primary0 = primaryAction(actions, order);
  // In einem Zug: wer am Auftrag arbeitet, sieht den Abschluss direkt (Text, Foto, fertig), ohne weiteren Tipp.
  const direct: ActionType | null = order.status === "inProgress" && order.ownerId === meId && (primary0 === "complete" || primary0 === "submit") ? primary0 : null;
  const [mode, setMode] = useState<ActionType | null>(direct);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [firm, setFirm] = useState<string | null>(null);
  const [until, setUntil] = useState<string | null>(null);
  const [used, setUsed] = useState<Record<string, number>>({});
  const critical = order.priority === "critical";
  const primary = primaryAction(actions, order);
  // Kritisch: «Abschliessen» ist nie direkt möglich; die Statusmaschine verlangt die Prüfung.
  const secondary = actions.filter((a) => a !== primary && !(critical && a === "complete"));

  const close = () => { setMode(null); setText(""); setFiles([]); setFirm(null); setUntil(null); setUsed({}); };
  const trigger = (a: ActionType) => {
    if (prompts[a]) { setMode(a); return; }
    if (a === "assign") { void run({ type: "assign", ownerId: meId }); return; }
    void run({ type: a } as OrderAction);
  };
  const confirm = async () => {
    if (!mode) return;
    const t = text.trim();
    const action: OrderAction = mode === "submit" ? { type: "submit", summary: t } : mode === "complete" ? { type: "complete", summary: t }
      : mode === "block" ? { type: "block", reason: t, contactId: firm, until } : ({ type: mode, reason: t } as OrderAction);
    const material = Object.entries(used).filter(([, n]) => n > 0).map(([itemId, amount]) => ({ itemId, amount }));
    if (await run(action, mode === "submit" ? files : [])) {
      if (material.length && takeMaterial) await takeMaterial(material);
      close();
    }
  };

  if (mode) {
    const p = prompts[mode]!;
    const needPhoto = mode === "submit" && critical;
    const ready = !!text.trim() && (!needPhoto || files.length > 0);
    return (
      <form className="rounded-lg border-2 border-ground bg-surface p-4 md:p-6 motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]" onSubmit={(e) => { e.preventDefault(); if (ready) void confirm(); }}>
        <p className="mb-4 flex items-center gap-2 text-[12.5px] font-semibold text-muted"><Icon name={icons[mode]} size={16} />{actionLabel[mode]}</p>
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label={p.question} hint={p.hint || undefined}>
          <textarea className={cx(inputCls, "text-[16px]")} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={p.placeholder} autoFocus={mode !== direct} />
        </Field>
        {(mode === "complete" || mode === "submit") && (
          <div className="-mt-3 mb-5 flex flex-wrap gap-1.5" aria-label="Schnellantworten">
            {["Repariert", "Ersetzt", "Gereinigt", "Kontrolliert, in Ordnung"].map((q) => (
              <button key={q} type="button" aria-pressed={text === q} onClick={() => setText(text === q ? "" : q)}
                className={cx("inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors duration-[120ms]", text === q ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected")}>{q}</button>
            ))}
          </div>
        )}
        {mode === "block" && (
          <div className="-mt-2 mb-5">
            <p className="mb-2 text-[14.5px] font-semibold">Wartet auf eine Firma? <span className="font-normal text-muted">freiwillig</span></p>
            {contacts.length === 0 ? (
              <p className="text-[13.5px] text-muted">Noch keine Firmen erfasst. <Link href="/firmen" className="font-semibold text-ink underline underline-offset-4">Firma erfassen</Link></p>
            ) : (
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Firma">
                {contacts.slice(0, 8).map((c) => (
                  <button key={c.id} type="button" role="radio" aria-checked={firm === c.id} onClick={() => { setFirm(firm === c.id ? null : c.id); if (!text.trim()) setText(`Wartet auf ${c.name}`); }}
                    className={cx("inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13.5px] font-semibold", firm === c.id ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected")}>
                    {c.name}{c.trade ? <span className="ml-1 font-normal opacity-70">· {c.trade}</span> : null}
                  </button>
                ))}
              </div>
            )}
            {firm && (
              <div className="mt-3">
                <p className="mb-2 text-[13.5px] text-muted">Zugesagt bis: danach steht der Auftrag wieder unter «Aufgaben» mit «nachfragen».</p>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Zugesagt bis">
                  {([["tomorrow", "Morgen"], ["week", "Bis Freitag"], ["next", "Nächste Woche"]] as const).map(([k, l]) => {
                    const v = k === "next" ? (() => { const d = new Date(dueAtFor("week", new Date(), dayEnd)!); d.setDate(d.getDate() + 7); return d.toISOString(); })() : dueAtFor(k, new Date(), dayEnd);
                    const on = !!until && !!v && until.slice(0, 10) === v.slice(0, 10);
                    return <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setUntil(on ? null : v)}
                      className={cx("inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13.5px] font-semibold", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected")}>{l}</button>;
                  })}
                </div>
              </div>
            )}
          </div>
        )}
        {(mode === "complete" || mode === "submit") && stock.length > 0 && takeMaterial && (
          <div className="mb-5">
            <p className="mb-2 text-[14.5px] font-semibold">Was hast du gebraucht? <span className="font-normal text-muted">freiwillig</span></p>
            <ul className="flex flex-wrap gap-1.5">
              {stock.slice(0, 8).map((i) => {
                const n = used[i.id] ?? 0;
                return (
                  <li key={i.id} className={cx("inline-flex min-h-11 items-center rounded-full border text-[13.5px]", n ? "border-primary" : "border-control")}>
                    <button type="button" onClick={() => setUsed({ ...used, [i.id]: n + 1 })} className="inline-flex min-h-11 items-center gap-1.5 pl-3.5 pr-2 font-semibold" aria-label={`${i.name}: eins mehr`}>
                      {n > 0 && <span className="tnum">{n} ×</span>}{i.name}
                    </button>
                    {n > 0 && <button type="button" onClick={() => setUsed({ ...used, [i.id]: n - 1 })} className="grid h-11 w-9 place-items-center text-muted" aria-label={`${i.name}: eins weniger`}>−</button>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {p.photo && <PhotoField files={files} onChange={setFiles} label="Foto als Nachweis" optional={!needPhoto} required={needPhoto}
          hint={needPhoto ? "Pflicht bei kritischen Aufträgen. Keine Personen fotografieren." : undefined} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={p.tone === "danger" ? "danger" : "primary"} disabled={!ready || busy} className={cx("w-full sm:w-auto", p.tone === "danger" && "!bg-danger !text-white hover:!bg-[#8a252a] dark:!text-[#0A2724] dark:hover:!bg-[#ffb3ac]")}>
            {busy ? "Speichert …" : p.confirm}
          </Button>
          <Button variant="quiet" onClick={close} className="w-full sm:w-auto">{mode === direct ? "Andere Schritte" : "Zurück"}</Button>
        </div>
        {!ready && <p className="mt-3 text-[12.5px] text-muted">{needPhoto && !files.length && text.trim() ? "Foto fehlt." : "Text fehlt."}</p>}
      </form>
    );
  }

  const others = secondary.filter((a) => a !== "cancel");
  const above = hero && (primary === "start" || (primary === "assign" && !lead));
  const top = (primary && !above) || error || critical;
  if (!top && !others.length && !secondary.includes("cancel")) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      {top && <div className="p-4 md:p-6">
        {error && <Notice tone="danger">{error}</Notice>}
        {critical && <Notice tone="warning">Kritisch: Abschluss mit Foto und Prüfung durch eine zweite Person.</Notice>}
        {primary === "assign" && lead ? (
          <>
            <p className="mb-3 text-[14.5px] font-semibold">{order.ownerId ? "Neu zuweisen" : "Wer übernimmt?"}</p>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-2">
              {members.filter((m) => m.active).map((m) => (
                <li key={m.id}>
                  <button type="button" disabled={busy || m.id === order.ownerId} onClick={() => void run({ type: "assign", ownerId: m.id })} aria-current={m.id === order.ownerId || undefined}
                    className="flex min-h-14 w-full items-center gap-3 rounded-md border border-control px-3 text-left transition-colors duration-[120ms] hover:border-ground hover:bg-selected disabled:opacity-45">
                    <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold", m.id === meId ? "bg-growth text-ground" : "bg-ground text-concrete")}>{initials(m.displayName)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.id === meId ? "Ich" : m.displayName}</span>{m.id === order.ownerId && <span className="block text-[12.5px] font-medium text-muted">zuständig</span>}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : primary && !above && (
          <>
            <Button variant="primary" disabled={busy} onClick={() => trigger(primary)} className="min-h-14 w-full text-[16px] sm:w-auto sm:min-w-64">
              <Icon name={icons[primary]} />{primary === "assign" ? "Übernehmen" : actionLabel[primary]}
            </Button>
          </>
        )}
      </div>}
      {(others.length > 0 || secondary.includes("cancel")) && (
        <div className={cx("flex flex-wrap items-center gap-1 px-2 py-2 md:px-4", top && "border-t border-line")}>
          {others.map((a) => (
            <Button key={a} variant="quiet" disabled={busy} onClick={() => trigger(a)} className="min-h-11 text-[13.5px]"><Icon name={icons[a]} size={20} />{a === "assign" ? "Übernehmen" : actionLabel[a]}</Button>
          ))}
          {secondary.includes("cancel") && (
            <Button variant="quiet" disabled={busy} onClick={() => trigger("cancel")} className="ml-auto min-h-11 text-[13.5px] !text-danger hover:!bg-[#fbeeee] dark:bg-[#3a2222]">{actionLabel.cancel}</Button>
          )}
        </div>
      )}
    </div>
  );
}
