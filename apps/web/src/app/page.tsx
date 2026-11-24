"use client";
import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { can, priorityLabel, type Issue, type Priority } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, locationPath } from "@/lib/format";
import { Button, Empty, Field, inputCls, LinkButton, List, PageHeader, Section } from "@/components/ui";
import { isTerminal, OrderRow } from "@/components/order-row";

export default function TodayPage() {
  const { me, members } = useApp();
  const data = useData(async (r) => {
    const [orders, issues, locations] = await Promise.all([r.orders(), r.issues(), r.locations()]);
    return { orders, issues, locations };
  });
  if (!data) return <p className="text-muted" aria-busy="true">Lädt …</p>;
  const { orders, issues, locations } = data;
  const open = orders.filter((o) => !isTerminal(o));
  const critical = open.filter((o) => o.priority === "critical");
  const mine = open.filter((o) => o.ownerId === me.id);
  const unassigned = open.filter((o) => !o.ownerId && o.priority !== "critical");
  const review = open.filter((o) => o.status === "review" && me.role === "lead");
  const inbox = issues.filter((i) => i.status === "new");
  const today = new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
  const props = { locations, members };

  return (
    <>
      <PageHeader title="Heute" eyebrow={today}>
        <LinkButton href="/scan">Scannen</LinkButton>
        <LinkButton href="/erfassen" variant="primary">Meldung erfassen</LinkButton>
      </PageHeader>

      {critical.length > 0 && (
        <section aria-label="Gefahr" className="mb-8 rounded-xl border-2 border-danger bg-surface p-4">
          <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold text-danger"><TriangleAlert size={18} aria-hidden />Gefahr gemeldet</h2>
          <p className="mb-3 text-[14px] text-muted">Es gilt der Notfallprozess vor Ort. hält. dokumentiert, sperrt aber keine Tür und ersetzt keinen Notruf. Solange kein Server verbunden ist, wird niemand automatisch benachrichtigt.</p>
          <List>{critical.map((o) => <OrderRow key={o.id} order={o} {...props} />)}</List>
        </section>
      )}

      <Section title="Meine Aufträge" aside={`${mine.length} offen`}>
        {mine.length ? <List>{mine.map((o) => <OrderRow key={o.id} order={o} {...props} />)}</List> : <Empty title="Nichts offen für dich">Unzugewiesene Aufträge findest du weiter unten.</Empty>}
      </Section>

      {review.length > 0 && (
        <Section title="Zur Prüfung" aside={`${review.length}`}>
          <List>{review.map((o) => <OrderRow key={o.id} order={o} {...props} />)}</List>
        </Section>
      )}

      {unassigned.length > 0 && (
        <Section title="Unzugewiesen" aside={`${unassigned.length}`}>
          <List>{unassigned.map((o) => <OrderRow key={o.id} order={o} {...props} />)}</List>
        </Section>
      )}

      <Section title="Eingang" aside={`${inbox.length} neue Meldungen`}>
        {inbox.length === 0 ? <Empty title="Keine neuen Meldungen" /> : (
          <ul className="flex flex-col gap-3">
            {inbox.map((i) => (
              <li key={i.id} className="rounded-xl border border-line bg-surface p-4">
                <p className="font-semibold">{i.description}</p>
                <p className="text-[13px] text-muted">
                  {locationPath(i.locationId, locations)} · {members.find((m) => m.id === i.reporterId)?.displayName ?? "Unbekannt"} · {fmtDateTime(i.createdAt)}
                  {i.photoIds.length > 0 && ` · ${i.photoIds.length} Foto`}
                </p>
                {can(me.role, "issue.triage") ? <Triage issue={i} /> : <p className="mt-2 text-[13px] text-muted">Die Leitung macht daraus einen Auftrag.</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function Triage({ issue }: { issue: Issue }) {
  const { repo, me, members, refresh } = useApp();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(issue.description.slice(0, 80));
  const [ownerId, setOwnerId] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [error, setError] = useState<string | null>(null);
  if (!open) return <Button className="mt-3" onClick={() => setOpen(true)}>Auftrag erstellen</Button>;
  const save = async () => {
    const res = await repo.convertIssue(issue.id, { title, priority, ownerId: ownerId || null, dueAt: null }, me);
    if (res.ok) refresh(); else setError(res.message ?? "Der Auftrag konnte nicht erstellt werden.");
  };
  return (
    <form className="mt-3 grid gap-x-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="sm:col-span-3"><Field label="Titel" error={error}><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required /></Field></div>
      <Field label="Verantwortlich">
        <select className={inputCls} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
          <option value="">Noch offen lassen</option>
          {members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
        </select>
      </Field>
      <Field label="Priorität">
        <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
          {(["low", "normal", "high", "critical"] as const).map((p) => <option key={p} value={p}>{priorityLabel[p]}</option>)}
        </select>
      </Field>
      <div className="flex items-end gap-2 pb-4"><Button variant="primary" type="submit">Erstellen</Button><Button onClick={() => setOpen(false)}>Abbrechen</Button></div>
    </form>
  );
}
