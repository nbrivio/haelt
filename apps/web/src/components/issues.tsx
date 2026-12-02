"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { can, DEFAULT_DAY_END, dueAtFor, issueKindLabel, issueStatusLabel, priorityLabel, type Issue, type IssueStatus, type Location, type Priority } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { fetchReporterContact } from "@/lib/remote";
import { fmtWhen, locationCode, locationPath } from "@/lib/format";
import { Button, cx, Field, Icon, inputCls, Photo, Pill, type IconName } from "./ui";

const statusStyle: Record<IssueStatus, ["warning" | "ink" | "success" | "muted", IconName]> = {
  new: ["warning", "message"], triaged: ["ink", "inspection"], linked: ["ink", "work-order"], resolved: ["success", "check"], dismissed: ["muted", "close"],
};

export const isInbox = (i: Issue) => i.status === "new" || i.status === "triaged";

/** Kontakt bei Meldungen von aussen: im Team verschlüsselt auf dem Server, nur die Leitung lädt ihn (ADR 0031). */
function useContact(i: Issue): string | null {
  const { team, me } = useApp();
  const [fetched, setFetched] = useState<string | null>(null);
  const need = i.reporterId === "extern" && !i.reporterContact && team && can(me.role, "issue.triage");
  useEffect(() => {
    if (!need) return;
    let live = true;
    void fetchReporterContact(i.orgId, i.id).then((c) => { if (live) setFetched(c); });
    return () => { live = false; };
  }, [need, i.orgId, i.id]);
  return i.reporterContact ?? fetched;
}

export function IssueCard({ issue: i, locations, triage, open = false, onDone }: { issue: Issue; locations: Location[]; triage: boolean; open?: boolean; onDone?(): void }) {
  const { members } = useApp();
  const [tone, icon] = statusStyle[i.status];
  const contact = useContact(i);
  const reporter = i.reporterId === "extern" ? `Von aussen${contact ? ` · ${contact}` : ""}` : members.find((m) => m.id === i.reporterId)?.displayName ?? "Unbekannt";
  return (
    <li className={cx("rounded-lg border bg-surface p-4 md:p-5", i.hazard && isInbox(i) ? "border-2 border-danger" : "border-line")}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {i.hazard && <Pill tone="danger" icon="alert">Gefahr</Pill>}
        <Pill tone={tone} icon={icon}>{issueStatusLabel[i.status]}</Pill>
        {i.kind && i.kind !== "hazard" && <span className="text-[12.5px] font-medium">{issueKindLabel[i.kind]}</span>}
        <span className="ml-auto text-[12.5px] text-muted">{reporter} · {fmtWhen(i.createdAt)}</span>
      </div>
      <p className="text-[17px] font-semibold leading-snug">{i.description}</p>
      <Link href={`/areal?ort=${i.locationId}`} title="Auf dem Areal zeigen" className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-[13.5px] text-muted underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
        <Icon name="pin" size={16} /><span className="font-mono text-[12.5px]">{locationCode(i.locationId, locations)}</span> · {locationPath(i.locationId, locations)}
      </Link>
      {i.photoIds.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{i.photoIds.map((p) => <Photo key={p} id={p} alt="Foto zur Meldung" />)}</div>}
      {i.status === "dismissed" && i.dismissReason && <p className="mt-3 text-[14.5px]"><span className="font-semibold">Geschlossen:</span> {i.dismissReason}</p>}
      {i.relatedOrderId && (
        <Link href={`/auftraege/detail?id=${i.relatedOrderId}`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-[14.5px] font-semibold underline decoration-line underline-offset-4 hover:decoration-ink">
          Zum Auftrag<Icon name="arrow-right" size={16} />
        </Link>
      )}
      {triage ? <Triage issue={i} startOpen={open} onDone={onDone} /> : i.status === "new" && <p className="mt-3 text-[13.5px] text-muted">Wartet auf die Leitung.</p>}
    </li>
  );
}

const chip = (on: boolean) => cx("inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors duration-[120ms]", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");


/** Sichten: Auftrag daraus machen (wer, wie dringend, bis wann) oder begründet schliessen. Alles mit Tippen. */
function Triage({ issue, startOpen = false, onDone }: { issue: Issue; startOpen?: boolean; onDone?(): void }) {
  const { repo, me, members, refresh, org } = useApp();
  const [mode, setMode] = useState<"idle" | "order" | "dismiss">(startOpen ? "order" : "idle");
  const [title, setTitle] = useState(issue.description.slice(0, 80));
  const [ownerId, setOwnerId] = useState<string>("");
  const [priority, setPriority] = useState<Priority>(issue.hazard ? "critical" : "normal");
  const [due, setDue] = useState<"none" | "today" | "tomorrow" | "week">(issue.hazard ? "today" : "none");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (mode === "idle") {
    return (
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <Button variant="primary" onClick={() => setMode("order")} className="w-full sm:w-auto"><Icon name="work-order" size={20} />Auftrag erstellen</Button>
        <Button variant="quiet" onClick={() => setMode("dismiss")} className="w-full sm:w-auto">Ohne Auftrag schliessen</Button>
      </div>
    );
  }
  const save = async () => {
    setBusy(true); setError(null);
    const res = mode === "order"
      ? await repo.convertIssue(issue.id, { title, priority, ownerId: ownerId || null, dueAt: dueAtFor(due, new Date(), org.dayEnd) }, me)
      : await repo.dismissIssue(issue.id, reason, me);
    setBusy(false);
    if (res.ok) { onDone?.(); refresh(); } else setError(res.message ?? "Das hat nicht geklappt.");
  };

  if (mode === "dismiss") {
    return (
      <form className="mt-4 border-t border-line pt-4 motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) void save(); }}>
        <p className="mb-2 text-[14.5px] font-semibold">Warum ohne Auftrag?</p>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {["Doppelt gemeldet", "Kein Mangel", "Bereits erledigt"].map((r) => <button key={r} type="button" aria-pressed={reason === r} className={chip(reason === r)} onClick={() => setReason(r)}>{r}</button>)}
        </div>
        <Field label="Begründung" hint="Die meldende Person sieht später, warum." error={error}>
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="oder eigene Begründung" />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={!reason.trim() || busy} className="w-full sm:w-auto">Meldung schliessen</Button>
          <Button variant="quiet" onClick={() => setMode("idle")} className="w-full sm:w-auto">Zurück</Button>
        </div>
      </form>
    );
  }

  return (
    <form className="mt-4 border-t border-line pt-4 motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void save(); }}>
      <Field label="Titel des Auftrags" error={error}><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required /></Field>
      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[13.5px] font-medium">Wer?</legend>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!ownerId} className={chip(!ownerId)} onClick={() => setOwnerId("")}>Noch offen</button>
          {members.filter((m) => m.active).map((m) => (
            <button key={m.id} type="button" aria-pressed={ownerId === m.id} className={chip(ownerId === m.id)} onClick={() => setOwnerId(m.id)}>{m.id === me.id ? "Ich" : m.displayName}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[13.5px] font-medium">Wie dringend?</legend>
        <div className="flex flex-wrap gap-1.5">
          {(["low", "normal", "high", "critical"] as const).map((p) => (
            <button key={p} type="button" aria-pressed={priority === p} onClick={() => setPriority(p)}
              className={cx(chip(priority === p), p === "critical" && priority === p && "!border-danger !bg-danger !text-white dark:!text-[#0A2724]")}>{p === "critical" && <Icon name="alert" size={16} />}{priorityLabel[p]}</button>
          ))}
        </div>
        {priority === "critical" && <p className="mt-1.5 text-[12.5px] text-muted">Kritisch: Abschluss mit Foto und Prüfung durch eine zweite Person.</p>}
      </fieldset>
      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[13.5px] font-medium">Bis wann? <span className="font-normal text-muted">· jeweils {org.dayEnd ?? DEFAULT_DAY_END} Uhr</span></legend>
        <div className="flex flex-wrap gap-1.5">
          {([["none", "Ohne Termin"], ["today", "Heute"], ["tomorrow", "Morgen"], ["week", "Bis Freitag"]] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={due === k} className={chip(due === k)} onClick={() => setDue(k)}>{l}</button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" type="submit" disabled={busy || !title.trim()} className="w-full sm:w-auto">Auftrag erstellen</Button>
        <Button variant="quiet" onClick={() => setMode("idle")} className="w-full sm:w-auto">Zurück</Button>
      </div>
    </form>
  );
}
