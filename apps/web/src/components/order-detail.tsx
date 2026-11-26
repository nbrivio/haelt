"use client";
import Link from "next/link";
import { useState } from "react";
import { actionLabel, availableActions, statusLabel, transitionErrorLabel, type OrderAction, type TransitionError } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, isOverdue, locationCode, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { BackLink, Card, Empty, Facts, Icon, LateDot, Loading, PageHeader, Photo, PriorityPill, Section, StatusPill, Timeline } from "@/components/ui";
import { NextStep } from "./next-step";
import { buildTour, nextInTour } from "./home/today";

/** Ein Auftrag: nächster Schritt, Fakten, Verlauf. Ganze Seite auf dem Handy, rechte Spalte ab Tablet. */
export function OrderDetail({ id, embedded = false, hideLocation = false, bare = false }: { id: string; embedded?: boolean; hideLocation?: boolean; /** «Heute»: Titel, Ort und Fälligkeit stehen schon auf der Fläche. */ bare?: boolean }) {
  const { repo, me, members, refresh } = useApp();
  const data = useData(async (r) => {
    const order = await r.order(id);
    if (!order) return null;
    const [events, locations, asset, orders, issues, assets, plans] = await Promise.all([r.orderEvents(id), r.locations(), order.assetId ? r.asset(order.assetId) : undefined, r.orders(), r.issues(), r.assets(), r.controlPlans()]);
    return { order, events, locations, asset, orders, issues, assets, plans };
  }, [id]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Ab Tablet: beim Wechsel in der Liste nicht den Stand des vorherigen Auftrags zeigen.
  if (data === undefined || (data && data.order.id !== id)) return <Loading />;
  if (data === null) return <Empty title="Auftrag nicht gefunden" action={<BackLink href="/auftraege">Zu den Aufträgen</BackLink>}>Auf diesem Gerät nicht vorhanden.</Empty>;
  const { order, events, locations, asset } = data;
  const actions = availableActions(order, me);
  const late = order.status !== "completed" && order.status !== "cancelled" && isOverdue(order.dueAt);
  // Nach dem Abschluss: weiter im selben Gebäude, sonst das Dringendste (nur auf der eigenen Seite, in «Heute» rückt die Liste nach).
  const doneForMe = actions.length === 0 || order.status === "review" || order.status === "completed";
  const nextUp = !embedded && doneForMe ? nextInTour(buildTour({ orders: data.orders, issues: data.issues, locations, assets: data.assets, plans: data.plans, members }, me), order.locationId, locations, `o-${order.id}`) : undefined;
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
      setError("Foto nicht lesbar. Anderes Bild wählen.");
      return false;
    } finally { setBusy(false); }
  };

  return (
    <>
      {!embedded && <BackLink href="/auftraege">Aufträge</BackLink>}
      {!bare && <PageHeader title={order.title}
        eyebrow={hideLocation ? undefined : <Link href={`/areal?ort=${order.locationId}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-sm underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink" title="Auf dem Areal zeigen"><Icon name="pin" size={16} /><span className="whitespace-nowrap font-mono text-[13px]">{locationCode(order.locationId, locations)}</span> · {locationPath(order.locationId, locations)}</Link>}>
        <PriorityPill priority={order.priority} /><StatusPill status={order.status} />
      </PageHeader>}

      {bare ? (
        <div className="mb-8 empty:hidden last:mb-0">
          {actions.length > 0 && <NextStep key={`${order.id}-${order.status}`} order={order} actions={actions} busy={busy} error={error} members={members} meId={me.id} lead={me.role === "lead"} run={run} hero />}
        </div>
      ) : (
        <Section title="Nächster Schritt">
          {actions.length === 0 ? <Empty title="Nichts zu tun" shape="03-steps">Status: {statusLabel[order.status]}.</Empty> : (
            <NextStep key={`${order.id}-${order.status}`} order={order} actions={actions} busy={busy} error={error} members={members} meId={me.id} lead={me.role === "lead"} run={run} />
          )}
        </Section>
      )}

      {nextUp && (
        <Link href={nextUp.href} className="mb-8 flex min-h-16 items-center gap-3 rounded-lg bg-ground px-4 py-3 text-concrete">
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-growth">Weiter{nextUp.same ? " im selben Gebäude" : ""}</span>
            <span className="block truncate text-[16px] font-semibold"><span className="font-mono text-[13px] font-normal text-sky">{nextUp.code}</span> {nextUp.title}</span>
          </span>
          <Icon name="arrow-right" />
        </Link>
      )}

      {(!bare || asset || order.blockedReason || order.completionSummary || order.evidencePhotoIds.length > 0) && <Card className="mb-10">
        <Facts items={bare ? (asset ? [["Objekt", <Link key="a" className="underline decoration-line underline-offset-4 hover:decoration-ink" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link>]] : []) : [
          ["Verantwortlich", name(order.ownerId)],
          ["Fällig", <span key="d" className="tnum inline-flex items-center gap-2">{late && <LateDot />}{order.dueAt ? `${late ? "seit " : ""}${fmtDateTime(order.dueAt)}` : "Kein Termin"}</span>],
          ["Objekt", asset ? <Link key="a" className="underline decoration-line underline-offset-4 hover:decoration-ink" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link> : "Kein Objekt"],
        ]} />
        {order.blockedReason && <p className="mt-5 text-[15px]"><span className="font-semibold text-danger">Blockiert:</span> {order.blockedReason}</p>}
        {order.completionSummary && <p className="mt-5 text-[15px]"><span className="font-semibold">Ergebnis:</span> {order.completionSummary}</p>}
        {order.reviewedById && <p className="mt-1 text-[14px] text-muted">Geprüft von {name(order.reviewedById)}</p>}
        {order.evidencePhotoIds.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{order.evidencePhotoIds.map((p) => <Photo key={p} id={p} alt="Nachweisfoto" />)}</div>}
      </Card>}

      {(!bare || events.length > 0) && <Section title="Verlauf">
        <Timeline empty="Kein Verlauf."
          items={events.map((e) => ({
            id: e.id,
            title: e.action === "created" ? "Erstellt" : actionLabel[e.action as OrderAction["type"]] ?? e.action,
            meta: `${statusLabel[e.toStatus]} · ${name(e.actorId)} · ${fmtDateTime(e.createdAt)}`,
            note: e.note,
          }))} />
      </Section>}
    </>
  );
}
