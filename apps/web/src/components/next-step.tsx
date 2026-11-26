"use client";
import { useState } from "react";
import { actionLabel, type Member, type OrderAction, type WorkOrder } from "@a-real/domain";
import { primaryAction, prompts } from "@/lib/next";
import { initials } from "./shell";
import { PhotoField } from "./photo-field";
import { Button, cx, Field, Icon, inputCls, Notice, type IconName } from "./ui";

type ActionType = OrderAction["type"];
const icons: Record<ActionType, IconName> = {
  assign: "user", start: "maintenance", block: "alert", unblock: "arrow-right", submit: "inspection",
  complete: "check", approve: "check", reject: "close", reopen: "sync", cancel: "close",
};
const after: Partial<Record<ActionType, string>> = {
  start: "Status wechselt auf «In Arbeit». Alle sehen, dass du dran bist.",
  submit: "Eine zweite Person prüft und bestätigt den Abschluss.",
  complete: "Der Auftrag ist danach erledigt und steht in der Historie des Ortes.",
  approve: "Der Auftrag gilt danach als erledigt.",
  unblock: "Der Auftrag geht zurück in Arbeit.",
  assign: "Die Person sieht den Auftrag danach unter «Für dich».",
};

/**
 * Nächster Schritt: genau eine Hauptaktion, gross und eindeutig. Weitere Schritte ruhig daneben.
 * Schritte mit Text stellen ihre eigene Frage, statt alles in ein Feld «Notiz» zu schreiben.
 */
export function NextStep({ order, actions, busy, error, members, meId, lead, run }: {
  order: WorkOrder; actions: ActionType[]; busy: boolean; error: string | null; members: Member[]; meId: string; lead: boolean;
  run(a: OrderAction, files?: File[]): Promise<boolean>;
}) {
  const primary0 = primaryAction(actions, order);
  // In einem Zug: wer am Auftrag arbeitet, sieht den Abschluss direkt (Text, Foto, fertig), ohne weiteren Tipp.
  const direct: ActionType | null = order.status === "inProgress" && order.ownerId === meId && (primary0 === "complete" || primary0 === "submit") ? primary0 : null;
  const [mode, setMode] = useState<ActionType | null>(direct);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const critical = order.priority === "critical";
  const primary = primaryAction(actions, order);
  // Kritisch: «Abschliessen» ist nie direkt möglich; die Statusmaschine verlangt die Prüfung.
  const secondary = actions.filter((a) => a !== primary && !(critical && a === "complete"));

  const close = () => { setMode(null); setText(""); setFiles([]); };
  const trigger = (a: ActionType) => {
    if (prompts[a]) { setMode(a); return; }
    if (a === "assign") { void run({ type: "assign", ownerId: meId }); return; }
    void run({ type: a } as OrderAction);
  };
  const confirm = async () => {
    if (!mode) return;
    const t = text.trim();
    const action: OrderAction = mode === "submit" ? { type: "submit", summary: t } : mode === "complete" ? { type: "complete", summary: t } : ({ type: mode, reason: t } as OrderAction);
    if (await run(action, mode === "submit" ? files : [])) close();
  };

  if (mode) {
    const p = prompts[mode]!;
    const needPhoto = mode === "submit" && critical;
    const ready = !!text.trim() && (!needPhoto || files.length > 0);
    return (
      <form className="rounded-lg border-2 border-ground bg-surface p-4 md:p-6 motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]" onSubmit={(e) => { e.preventDefault(); if (ready) void confirm(); }}>
        <p className="mb-4 flex items-center gap-2 text-[13px] font-semibold text-muted"><Icon name={icons[mode]} size={16} />{actionLabel[mode]}</p>
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label={p.question} hint={p.hint}>
          <textarea className={cx(inputCls, "text-[17px]")} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={p.placeholder} autoFocus={mode !== direct} />
        </Field>
        {(mode === "complete" || mode === "submit") && (
          <div className="-mt-3 mb-5 flex flex-wrap gap-1.5" aria-label="Schnellantworten">
            {["Repariert", "Ersetzt", "Gereinigt", "Kontrolliert, in Ordnung"].map((q) => (
              <button key={q} type="button" aria-pressed={text === q} onClick={() => setText(text === q ? "" : q)}
                className={cx("inline-flex min-h-11 items-center rounded-full border px-3.5 text-[14px] font-semibold transition-colors duration-[120ms]", text === q ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected")}>{q}</button>
            ))}
          </div>
        )}
        {p.photo && <PhotoField files={files} onChange={setFiles} label="Foto als Nachweis" optional={!needPhoto} required={needPhoto}
          hint={needPhoto ? "Kritische Aufträge brauchen ein Foto. Nur den Zustand fotografieren, keine Personen." : undefined} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={p.tone === "danger" ? "danger" : "primary"} disabled={!ready || busy} className={cx("w-full sm:w-auto", p.tone === "danger" && "!bg-danger !text-white hover:!bg-[#8a252a] dark:!text-[#161B19] dark:hover:!bg-[#ffb3ac]")}>
            {busy ? "Wird gespeichert …" : p.confirm}
          </Button>
          <Button variant="quiet" onClick={close} className="w-full sm:w-auto">{mode === direct ? "Andere Schritte" : "Zurück"}</Button>
        </div>
        {!ready && <p className="mt-3 text-[13px] text-muted">{needPhoto && !files.length && text.trim() ? "Es fehlt noch das Foto." : "Tippe eine Schnellantwort an oder schreib kurz, was gemacht wurde."}</p>}
      </form>
    );
  }

  const others = secondary.filter((a) => a !== "cancel");
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      {(primary || error || critical) && <div className="p-4 md:p-6">
        {error && <Notice tone="danger">{error}</Notice>}
        {critical && <Notice tone="warning">Kritischer Auftrag: Abschluss nur mit Foto und Prüfung durch eine zweite Person.</Notice>}
        {primary === "assign" && lead ? (
          <>
            <p className="mb-3 text-[15px] font-semibold">{order.ownerId ? "Neu zuweisen" : "Wer übernimmt?"}</p>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-2">
              {members.filter((m) => m.active).map((m) => (
                <li key={m.id}>
                  <button type="button" disabled={busy || m.id === order.ownerId} onClick={() => void run({ type: "assign", ownerId: m.id })} aria-current={m.id === order.ownerId || undefined}
                    className="flex min-h-14 w-full items-center gap-3 rounded-md border border-control px-3 text-left transition-colors duration-[120ms] hover:border-ground hover:bg-selected disabled:opacity-45">
                    <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[13px] font-semibold", m.id === meId ? "bg-growth text-ground" : "bg-ground text-concrete")}>{initials(m.displayName)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.id === meId ? "Ich" : m.displayName}</span>{m.id === order.ownerId && <span className="block text-[13px] font-medium text-muted">zuständig</span>}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : primary && (
          <>
            <Button variant="primary" disabled={busy} onClick={() => trigger(primary)} className="min-h-14 w-full text-[17px] sm:w-auto sm:min-w-64">
              <Icon name={icons[primary]} />{primary === "assign" ? "Übernehmen" : actionLabel[primary]}
            </Button>
            {after[primary] && <p className="mt-2 text-[14px] text-muted">{after[primary]}</p>}
          </>
        )}
      </div>}
      {(others.length > 0 || secondary.includes("cancel")) && (
        <div className={cx("flex flex-wrap items-center gap-1 px-2 py-2 md:px-4", (primary || error || critical) && "border-t border-line")}>
          {others.map((a) => (
            <Button key={a} variant="quiet" disabled={busy} onClick={() => trigger(a)} className="min-h-11 text-[14px]"><Icon name={icons[a]} size={20} />{a === "assign" ? "Übernehmen" : actionLabel[a]}</Button>
          ))}
          {secondary.includes("cancel") && (
            <Button variant="quiet" disabled={busy} onClick={() => trigger("cancel")} className="ml-auto min-h-11 text-[14px] !text-danger hover:!bg-[#fbeeee] dark:bg-[#3a2222]">{actionLabel.cancel}</Button>
          )}
        </div>
      )}
    </div>
  );
}
