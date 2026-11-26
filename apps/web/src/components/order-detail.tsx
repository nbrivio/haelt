"use client";
import Link from "next/link";
import { useState } from "react";
import { actionLabel, availableActions, statusLabel, transitionErrorLabel, type OrderAction, type TransitionError } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, isOverdue, locationCode, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { BackLink, Card, cx, Empty, Facts, Icon, Loading, PageHeader, Photo, PriorityPill, Section, StatusPill, Timeline } from "@/components/ui";
import { NextStep } from "./next-step";

/** Ein Auftrag: nächster Schritt, Fakten, Verlauf. Ganze Seite auf dem Handy, rechte Spalte ab Tablet. */
export function OrderDetail({ id, embedded = false, hideLocation = false }: { id: string; embedded?: boolean; hideLocation?: boolean }) {
  const { repo, me, members, refresh } = useApp();
  const data = useData(async (r) => {
    const order = await r.order(id);
    if (!order) return null;
    const [events, locations, asset] = await Promise.all([r.orderEvents(id), r.locations(), order.assetId ? r.asset(order.assetId) : undefined]);
    return { order, events, locations, asset };
  }, [id]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Ab Tablet: beim Wechsel in der Liste nicht den Stand des vorherigen Auftrags zeigen.
  if (data === undefined || (data && data.order.id !== id)) return <Loading />;
  if (data === null) return <Empty title="Auftrag nicht gefunden" action={<BackLink href="/auftraege">Zu den Aufträgen</BackLink>}>Er wurde vielleicht auf einem anderen Gerät erstellt und ist hier noch nicht vorhanden.</Empty>;
  const { order, events, locations, asset } = data;
  const actions = availableActions(order, me);
  const late = order.status !== "completed" && order.status !== "cancelled" && isOverdue(order.dueAt);
  const name = (mid: string | null) => members.find((m) => m.id === mid)?.displayName ?? "Niemand";

  const run = async (action: OrderAction, files: File[] = []): Promise<boolean> => {
    setBusy(true); setError(null);
    try {
      const photos = await Promise.all(files.map((f) => preparePhoto(f)));
      const res = await repo.transition(order.id, order.version, action, photos, me);
      if (res.ok) { refresh(); return true; }
      setError(res.message ?? transitionErrorLabel[res.error as TransitionError] ?? "Das hat nicht geklappt.");
      return false;
    } catch {
      setError("Ein Foto konnte nicht verarbeitet werden. Bitte ein anderes Bild wählen.");
      return false;
    } finally { setBusy(false); }
  };

  return (
    <>
      {!embedded && <BackLink href="/auftraege">Aufträge</BackLink>}
      <PageHeader title={order.title}
        eyebrow={hideLocation ? undefined : <Link href={`/areal?ort=${order.locationId}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-sm underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink" title="Auf dem Areal zeigen"><Icon name="pin" size={16} /><span className="whitespace-nowrap font-mono text-[13px]">{locationCode(order.locationId, locations)}</span> · {locationPath(order.locationId, locations)}</Link>}>
        <PriorityPill priority={order.priority} /><StatusPill status={order.status} />
      </PageHeader>

      <Section title="Nächster Schritt">
        {actions.length === 0 ? <Empty title="Für dich gibt es hier nichts zu tun" shape="03-steps">Status: {statusLabel[order.status]}.</Empty> : (
          <NextStep order={order} actions={actions} busy={busy} error={error} members={members} meId={me.id} lead={me.role === "lead"} run={run} />
        )}
      </Section>

      <Card className="mb-10">
        <Facts items={[
          ["Verantwortlich", name(order.ownerId)],
          ["Fällig", <span key="d" className={cx("tnum", late && "text-danger")}>{order.dueAt ? `${fmtDateTime(order.dueAt)}${late ? " · überfällig" : ""}` : "Kein Termin"}</span>],
          ["Objekt", asset ? <Link key="a" className="underline decoration-line underline-offset-4 hover:decoration-ink" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link> : "Kein Objekt"],
        ]} />
        {order.blockedReason && <p className="mt-5 text-[15px]"><span className="font-semibold text-danger">Blockiert:</span> {order.blockedReason}</p>}
        {order.completionSummary && <p className="mt-5 text-[15px]"><span className="font-semibold">Ergebnis:</span> {order.completionSummary}</p>}
        {order.reviewedById && <p className="mt-1 text-[14px] text-muted">Geprüft von {name(order.reviewedById)}</p>}
        {order.evidencePhotoIds.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{order.evidencePhotoIds.map((p) => <Photo key={p} id={p} alt="Nachweisfoto" />)}</div>}
      </Card>

      <Section title="Verlauf">
        <Timeline empty="Für diesen Auftrag ist noch kein Verlauf vorhanden."
          items={events.map((e) => ({
            id: e.id,
            title: e.action === "created" ? "Erstellt" : actionLabel[e.action as OrderAction["type"]] ?? e.action,
            meta: `${statusLabel[e.toStatus]} · ${name(e.actorId)} · ${fmtDateTime(e.createdAt)}`,
            note: e.note,
          }))} />
      </Section>
    </>
  );
}
