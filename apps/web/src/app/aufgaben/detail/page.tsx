"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { actionLabel, availableActions, statusLabel, transitionErrorLabel, type OrderAction, type TransitionError } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { Button, Card, Empty, Field, inputCls, Notice, PageHeader, Photo, PriorityPill, Section, StatusPill } from "@/components/ui";

function Detail() {
  const id = useSearchParams().get("id") ?? "";
  const { repo, me, members, refresh } = useApp();
  const data = useData(async (r) => {
    const order = await r.order(id);
    if (!order) return null;
    const [events, locations, asset] = await Promise.all([r.orderEvents(id), r.locations(), order.assetId ? r.asset(order.assetId) : undefined]);
    return { order, events, locations, asset };
  }, [id]);
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (data === undefined) return <p className="text-muted" aria-busy="true">Lädt …</p>;
  if (data === null) return <Empty title="Auftrag nicht gefunden">Er wurde möglicherweise auf einem anderen Gerät erstellt und ist hier noch nicht vorhanden.</Empty>;
  const { order, events, locations, asset } = data;
  const actions = availableActions(order, me);
  const name = (mid: string | null) => members.find((m) => m.id === mid)?.displayName ?? "Niemand";

  const run = async (action: OrderAction) => {
    setBusy(true); setError(null);
    try {
      const photos = action.type === "submit" ? await Promise.all(files.map((f) => preparePhoto(f))) : [];
      const res = await repo.transition(order.id, order.version, action, photos, me);
      if (res.ok) { setNote(""); setFiles([]); refresh(); }
      else setError(res.message ?? transitionErrorLabel[res.error as TransitionError] ?? "Das hat nicht geklappt.");
    } catch {
      setError("Ein Foto konnte nicht verarbeitet werden. Bitte ein anderes Bild wählen.");
    } finally { setBusy(false); }
  };
  const has = (t: OrderAction["type"]) => actions.includes(t);
  const needsText = (["block", "submit", "complete", "reject", "reopen", "cancel"] as const).some(has);

  return (
    <>
      <PageHeader title={order.title} eyebrow={locationPath(order.locationId, locations)}>
        <PriorityPill priority={order.priority} /><StatusPill status={order.status} />
      </PageHeader>

      <Card className="mb-6">
        <dl className="grid gap-3 text-[14px] sm:grid-cols-3">
          <div><dt className="text-muted">Verantwortlich</dt><dd className="font-semibold">{name(order.ownerId)}</dd></div>
          <div><dt className="text-muted">Fällig</dt><dd className="font-semibold">{order.dueAt ? fmtDateTime(order.dueAt) : "Kein Termin"}</dd></div>
          <div><dt className="text-muted">Objekt</dt><dd className="font-semibold">{asset ? <Link className="underline" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link> : "Kein Objekt"}</dd></div>
        </dl>
        {order.blockedReason && <p className="mt-3 text-[14px]"><span className="font-semibold text-danger">Blockiert:</span> {order.blockedReason}</p>}
        {order.completionSummary && <p className="mt-3 text-[14px]"><span className="font-semibold">Ergebnis:</span> {order.completionSummary}</p>}
        {order.reviewedById && <p className="mt-1 text-[14px] text-muted">Geprüft von {name(order.reviewedById)}</p>}
        {order.evidencePhotoIds.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{order.evidencePhotoIds.map((p) => <Photo key={p} id={p} alt="Nachweisfoto" />)}</div>}
      </Card>

      <Section title="Nächster Schritt">
        {actions.length === 0 ? <Empty title="Für dich gibt es hier nichts zu tun">Status: {statusLabel[order.status]}.</Empty> : (
          <Card>
            {error && <Notice tone="danger">{error}</Notice>}
            {order.priority === "critical" && <Notice tone="warning">Kritischer Auftrag: Abschluss nur mit Foto als Nachweis und Prüfung durch eine zweite Person.</Notice>}
            {has("assign") && me.role === "lead" && (
              <div className="mb-4 flex flex-wrap items-end gap-2">
                <div className="min-w-48 flex-1"><Field label="Zuweisen an">
                  <select className={inputCls} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                    <option value="">Person wählen</option>
                    {members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}
                  </select>
                </Field></div>
                <Button className="mb-4" variant="primary" disabled={!assignee || busy} onClick={() => run({ type: "assign", ownerId: assignee })}>Zuweisen</Button>
              </div>
            )}
            {needsText && <Field label="Notiz" hint="Was wurde gemacht, oder warum geht es nicht weiter?"><textarea className={inputCls} rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
            {has("submit") && (
              <Field label="Foto als Nachweis" hint="Bitte keine Personen fotografieren. Standortdaten im Bild werden entfernt.">
                <input className={inputCls} type="file" accept="image/*" capture="environment" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
              </Field>
            )}
            <div className="flex flex-wrap gap-2">
              {has("assign") && me.role !== "lead" && <Button variant="primary" disabled={busy} onClick={() => run({ type: "assign", ownerId: me.id })}>{actionLabel.assign}</Button>}
              {has("start") && <Button variant="primary" disabled={busy} onClick={() => run({ type: "start" })}>{actionLabel.start}</Button>}
              {has("unblock") && <Button variant="primary" disabled={busy} onClick={() => run({ type: "unblock" })}>{actionLabel.unblock}</Button>}
              {has("approve") && <Button variant="primary" disabled={busy} onClick={() => run({ type: "approve" })}>{actionLabel.approve}</Button>}
              {has("submit") && <Button variant={order.priority === "critical" ? "primary" : "secondary"} disabled={busy} onClick={() => run({ type: "submit", summary: note })}>{actionLabel.submit}</Button>}
              {has("complete") && <Button variant="primary" disabled={busy} onClick={() => run({ type: "complete", summary: note })}>{actionLabel.complete}</Button>}
              {has("block") && <Button disabled={busy} onClick={() => run({ type: "block", reason: note })}>{actionLabel.block}</Button>}
              {has("reject") && <Button disabled={busy} onClick={() => run({ type: "reject", reason: note })}>{actionLabel.reject}</Button>}
              {has("reopen") && <Button disabled={busy} onClick={() => run({ type: "reopen", reason: note })}>{actionLabel.reopen}</Button>}
              {has("cancel") && <Button variant="danger" disabled={busy} onClick={() => run({ type: "cancel", reason: note })}>{actionLabel.cancel}</Button>}
            </div>
          </Card>
        )}
      </Section>

      <Section title="Verlauf">
        <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {events.map((e) => (
            <li key={e.id} className="px-4 py-3 text-[14px]">
              <span className="font-semibold">{e.action === "created" ? "Erstellt" : actionLabel[e.action as OrderAction["type"]] ?? e.action}</span>
              <span className="text-muted"> · {statusLabel[e.toStatus]} · {name(e.actorId)} · {fmtDateTime(e.createdAt)}</span>
              {e.note && <p className="text-muted">{e.note}</p>}
            </li>
          ))}
          {events.length === 0 && <li className="px-4 py-3 text-[14px] text-muted">Für diesen Demo-Auftrag ist noch kein Verlauf vorhanden.</li>}
        </ol>
      </Section>
    </>
  );
}
export default function OrderDetailPage() {
  return <Suspense fallback={<p className="text-muted">Lädt …</p>}><Detail /></Suspense>;
}
