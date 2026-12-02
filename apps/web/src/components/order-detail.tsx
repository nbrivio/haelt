"use client";
import Link from "next/link";
import { useState } from "react";
import { actionLabel, availableActions, can, repeatLabel, statusLabel, transitionErrorLabel, type Contact, type Location, type OrderAction, type Repeat, type TransitionError } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, isOverdue, locationCode, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { BackLink, Card, cx, Empty, Facts, Icon, LateDot, Loading, PageHeader, Photo, PriorityPill, Section, StatusPill, Timeline } from "@/components/ui";
import { NextStep } from "./next-step";
import { buildTour, nextInTour } from "./home/today";

/** Ein Auftrag: nächster Schritt, Fakten, Verlauf. Ganze Seite auf dem Handy, rechte Spalte ab Tablet. */
export function OrderDetail({ id, embedded = false, hideLocation = false, bare = false }: { id: string; embedded?: boolean; hideLocation?: boolean; /** «Heute»: Titel, Ort und Fälligkeit stehen schon auf der Fläche. */ bare?: boolean }) {
  const { repo, me, members, refresh, org } = useApp();
  const data = useData(async (r) => {
    const order = await r.order(id);
    if (!order) return null;
    const [events, locations, asset, orders, issues, assets, plans, contacts, stock] = await Promise.all([r.orderEvents(id), r.locations(), order.assetId ? r.asset(order.assetId) : undefined, r.orders(), r.issues(), r.assets(), r.controlPlans(), r.contacts(), r.stockItems()]);
    return { order, events, locations, asset, orders, issues, assets, plans, contacts, stock };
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
  const nextUp = !embedded && doneForMe ? nextInTour(buildTour({ orders: data.orders, issues: data.issues, locations, assets: data.assets, plans: data.plans, members, contacts: data.contacts }, me), order.locationId, locations, `o-${order.id}`) : undefined;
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

  const contacts = sortContacts(data.contacts, order.locationId, locations);
  const firm = order.waitContactId ? data.contacts.find((c) => c.id === order.waitContactId) : undefined;
  const takeMaterial = async (used: { itemId: string; amount: number }[]) => {
    for (const u of used) await repo.moveStock(u.itemId, "take", u.amount, order.id, me);
    refresh();
  };
  const step = { contacts, stock: data.stock, dayEnd: org.dayEnd, takeMaterial };
  const setRepeat = async (r: Repeat | null) => {
    const res = await repo.setOrderRepeat(order.id, order.version, r, me);
    if (res.ok) refresh(); else setError(res.message ?? transitionErrorLabel[res.error as TransitionError] ?? "Nicht gespeichert.");
  };

  return (
    <>
      {!embedded && <BackLink href="/auftraege">Aufträge</BackLink>}
      {!bare && <PageHeader title={order.title}
        eyebrow={hideLocation ? undefined : <Link href={`/areal?ort=${order.locationId}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-sm underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink" title="Auf dem Areal zeigen"><Icon name="pin" size={16} /><span className="whitespace-nowrap font-mono text-[12.5px]">{locationCode(order.locationId, locations)}</span> · {locationPath(order.locationId, locations)}</Link>}>
        <PriorityPill priority={order.priority} /><StatusPill status={order.status} />
      </PageHeader>}

      {bare ? (
        <div className="mb-8 empty:hidden last:mb-0">
          {actions.length > 0 && <NextStep key={`${order.id}-${order.status}`} order={order} actions={actions} busy={busy} error={error} members={members} meId={me.id} lead={me.role === "lead"} run={run} hero {...step} />}
        </div>
      ) : (
        <Section title="Nächster Schritt">
          {actions.length === 0 ? <Empty title="Nichts zu tun" shape="03-steps">Status: {statusLabel[order.status]}.</Empty> : (
            <NextStep key={`${order.id}-${order.status}`} order={order} actions={actions} busy={busy} error={error} members={members} meId={me.id} lead={me.role === "lead"} run={run} {...step} />
          )}
        </Section>
      )}

      {nextUp && (
        <Link href={nextUp.href} className="mb-8 flex min-h-16 items-center gap-3 rounded-lg bg-ground px-4 py-3 text-concrete">
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] font-semibold text-growth">Weiter{nextUp.same ? " im selben Gebäude" : ""}</span>
            <span className="block truncate text-[15px] font-semibold"><span className="font-mono text-[12.5px] font-normal text-sky">{nextUp.code}</span> {nextUp.title}</span>
          </span>
          <Icon name="arrow-right" />
        </Link>
      )}

      {(!bare || asset || order.blockedReason || order.completionSummary || order.evidencePhotoIds.length > 0) && <Card className="mb-10">
        <Facts items={bare ? (asset ? [["Objekt", <Link key="a" className="underline decoration-line underline-offset-4 hover:decoration-ink" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link>]] : []) : [
          ["Verantwortlich", name(order.ownerId)],
          ["Fällig", <span key="d" className="tnum inline-flex items-center gap-2">{late && <LateDot />}{order.dueAt ? `${late ? "seit " : ""}${fmtDateTime(order.dueAt)}` : "Kein Termin"}</span>],
          ...(asset ? [["Objekt", <Link key="a" className="underline decoration-line underline-offset-4 hover:decoration-ink" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link>] as [string, React.ReactNode]] : []),
        ]} />
        {order.blockedReason && <p className="mt-5 text-[14.5px]"><span className="font-semibold text-danger">Blockiert:</span> {order.blockedReason}{order.waitUntil ? <span className="text-muted"> · zugesagt bis {fmtDateTime(order.waitUntil)}</span> : null}</p>}
        {firm && <FirmLine contact={firm} />}
        {order.completionSummary && <p className="mt-5 text-[14.5px]"><span className="font-semibold">Ergebnis:</span> {order.completionSummary}</p>}
        {order.reviewedById && <p className="mt-1 text-[13.5px] text-muted">Geprüft von {name(order.reviewedById)}</p>}
        {(order.repeat || (can(me.role, "issue.triage") && order.status !== "completed" && order.status !== "cancelled")) && (
          <RepeatLine repeat={order.repeat ?? null} editable={can(me.role, "issue.triage") && order.status !== "completed" && order.status !== "cancelled"} onChange={(r) => void setRepeat(r)} />
        )}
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

/** Firmen im selben Gebäude zuerst, dann alle anderen. */
export function sortContacts(contacts: Contact[], locationId: string, locations: Location[]): Contact[] {
  const chain = new Set<string>();
  let l = locations.find((x) => x.id === locationId);
  while (l) { chain.add(l.id); l = l.parentId ? locations.find((x) => x.id === l!.parentId) : undefined; }
  const near = (c: Contact) => c.locationIds.some((id) => chain.has(id));
  return [...contacts].sort((a, b) => Number(near(b)) - Number(near(a)) || a.name.localeCompare(b.name, "de"));
}

/** Firma mit Anruf in einem Tipp. */
export function FirmLine({ contact: c }: { contact: Contact }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px]">
      <span><span className="font-semibold">{c.name}</span>{c.trade ? <span className="text-muted"> · {c.trade}</span> : null}</span>
      {c.phone && <a href={`tel:${c.phone.replace(/[^+0-9]/g, "")}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-control px-4 font-semibold hover:bg-selected"><Icon name="message" size={16} />Anrufen <span className="tnum font-normal text-muted">{c.phone}</span></a>}
      {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{c.email}</a>}
    </p>
  );
}

const REPEATS: [string, Repeat | null][] = [["Einmalig", null], ["Täglich", { unit: "day", every: 1 }], ["Wöchentlich", { unit: "week", every: 1 }], ["Alle 2 Wochen", { unit: "week", every: 2 }], ["Monatlich", { unit: "month", every: 1 }]];
/** Wiederholen: der nächste Auftrag entsteht beim Abschluss, mit demselben Ort und derselben Person. */
function RepeatLine({ repeat, editable, onChange }: { repeat: Repeat | null; editable: boolean; onChange(r: Repeat | null): void }) {
  const same = (a: Repeat | null, b: Repeat | null) => (a?.unit ?? null) === (b?.unit ?? null) && (a?.every ?? 0) === (b?.every ?? 0);
  if (!editable) return <p className="mt-3 flex items-center gap-2 text-[14.5px]"><Icon name="sync" size={16} />Wiederholt sich {repeat ? repeatLabel(repeat) : ""}</p>;
  return (
    <div className="mt-5">
      <p className="mb-2 text-[14.5px] font-semibold">Wiederholen</p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Wiederholen">
        {REPEATS.map(([l, r]) => (
          <button key={l} type="button" role="radio" aria-checked={same(repeat, r)} onClick={() => onChange(r)}
            className={cx("inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13.5px] font-semibold", same(repeat, r) ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected")}>{l}</button>
        ))}
      </div>
      {repeat && <p className="mt-2 text-[12.5px] text-muted">Nach dem Abschluss entsteht der nächste Auftrag automatisch.</p>}
    </div>
  );
}
