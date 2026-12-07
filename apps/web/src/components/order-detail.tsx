"use client";
import Link from "next/link";
import { useState } from "react";
import { actionLabel, availableActions, can, DEFAULT_DAY_END, priorityLabel, repeatLabel, statusLabel, transitionErrorLabel, type Contact, type Priority, type WorkOrder, type Location, type OrderAction, type Repeat, type TransitionError } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtDateTime, isOverdue, locationCode, locationPath } from "@/lib/format";
import { preparePhoto } from "@/lib/photo";
import { BackLink, Button, Card, cx, Empty, Facts, Field, Icon, inputCls, Notice, LateDot, Loading, PageHeader, Photo, PriorityPill, Section, StatusPill, Timeline } from "@/components/ui";
import { NextStep } from "./next-step";
import { Erfolg } from "./motion";
import { LocationPicker } from "./location-select";
import { DateBox, TimeBox } from "./fields";

/** Was nach dem eigenen Abschluss gezeigt wird. */
export interface Finished { id: string; title: string; review: boolean; repeat: boolean }

/** Ein Auftrag: nächster Schritt, Fakten, Verlauf. Ganze Seite auf dem Handy, rechte Spalte ab Tablet. */
export function OrderDetail({ id, embedded = false, hideLocation = false, bare = false, onFinished }: {
  id: string; embedded?: boolean; hideLocation?: boolean; /** «Heute»: Titel, Ort und Fälligkeit stehen schon auf der Fläche. */ bare?: boolean;
  /** Ab Tablet: der Auftrag verlässt nach dem Abschluss die Liste; die Seite zeigt den Erfolg dann an seiner Stelle. */
  onFinished?(done: Finished): void;
}) {
  const { repo, me, members, refresh, org } = useApp();
  const data = useData(async (r) => {
    const order = await r.order(id);
    if (!order) return null;
    const [events, locations, asset, orders, issues, assets, plans, contacts, stock] = await Promise.all([r.orderEvents(id), r.locations(), order.assetId ? r.asset(order.assetId) : undefined, r.orders(), r.issues(), r.assets(), r.controlPlans(), r.contacts(), r.stockItems()]);
    return { order, events, locations, asset, orders, issues, assets, plans, contacts, stock };
  }, [id]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  // Erfolg nur direkt nach dem eigenen Abschluss zeigen, nicht bei jedem Öffnen eines erledigten Auftrags
  const [justDone, setJustDone] = useState<string | null>(null);

  // Ab Tablet: beim Wechsel in der Liste nicht den Stand des vorherigen Auftrags zeigen.
  if (data === undefined || (data && data.order.id !== id)) return <Loading />;
  if (data === null) return <Empty art="besen" title="Auftrag nicht gefunden" action={<BackLink href="/offen">Zu den Aufgaben</BackLink>}>Auf diesem Gerät nicht vorhanden.</Empty>;
  const { order, events, locations, asset } = data;
  const actions = availableActions(order, me);
  const late = order.status !== "completed" && order.status !== "cancelled" && isOverdue(order.dueAt);
  // Nach dem Abschluss zurück zur Liste; welche Arbeit als nächste kommt, entscheidet der Hauswart (ADR 0025).
  const doneForMe = !embedded && (order.status === "review" || order.status === "completed");
  const mayEdit = can(me.role, "issue.triage") && order.status !== "completed" && order.status !== "cancelled";
  const name = (mid: string | null) => members.find((m) => m.id === mid)?.displayName ?? "Niemand";

  const run = async (action: OrderAction, files: File[] = []): Promise<boolean> => {
    setBusy(true); setError(null);
    try {
      const photos = await Promise.all(files.map((f) => preparePhoto(f)));
      const res = await repo.transition(order.id, order.version, action, photos, me);
      if (res.ok) {
        if ((action.type === "submit" || action.type === "complete" || action.type === "approve") && (res.value.status === "review" || res.value.status === "completed")) { navigator.vibrate?.(30); setJustDone(res.value.id); onFinished?.({ id: res.value.id, title: res.value.title, review: res.value.status === "review", repeat: !!res.value.repeat }); }
        refresh(); return true;
      }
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
      {!embedded && <BackLink href="/offen">Aufgaben</BackLink>}
      {!bare && <PageHeader title={order.title}
        eyebrow={hideLocation ? undefined : <Link href={`/areal?ort=${order.locationId}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-sm underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink" title="Auf dem Areal zeigen"><Icon name="pin" size={16} /><span className="whitespace-nowrap font-mono text-[12.5px]">{locationCode(order.locationId, locations)}</span> · {locationPath(order.locationId, locations)}</Link>}>
        <PriorityPill priority={order.priority} /><StatusPill status={order.status} />
      </PageHeader>}

      {justDone === order.id && (order.status === "review" || order.status === "completed") && (
        <div role="status" className="mb-6 flex items-center gap-4">
          <Erfolg size={48} tone="primary" />
          <p className="ar-in min-w-0" style={{ animationDelay: "200ms" }}>
            <span className="block font-display text-[22px] leading-tight tracking-[-0.02em]">{order.status === "review" ? "Erledigt, zur Abnahme" : "Erledigt"}</span>
            <span className="block text-[13.5px] text-muted">{order.status === "review" ? "Die Leitung schaut es an." : order.repeat ? "Der nächste Termin ist angelegt." : "Im Verlauf festgehalten."}</span>
          </p>
        </div>
      )}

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

      {doneForMe && (
        <Link href="/offen" className="mb-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-[14.5px] font-semibold text-on-primary">
          Zurück zu den Aufgaben<Icon name="arrow-right" size={20} />
        </Link>
      )}

      {editing && <Card className="mb-10"><EditOrder key={order.version} order={order} locations={locations} dayEnd={org.dayEnd ?? DEFAULT_DAY_END} onClose={() => setEditing(false)} /></Card>}
      {!editing && (!bare || mayEdit || asset || order.blockedReason || order.completionSummary || order.evidencePhotoIds.length > 0) && <Card className="mb-10">
        <Facts items={bare ? (asset ? [["Objekt", <Link key="a" className="underline decoration-line underline-offset-4 hover:decoration-ink" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link>]] : []) : [
          ["Verantwortlich", name(order.ownerId)],
          ["Fällig", <span key="d" className="tnum inline-flex items-center gap-2">{late && <LateDot />}{order.dueAt ? `${late ? "seit " : ""}${fmtDateTime(order.dueAt)}` : "Kein Termin"}</span>],
          ...(asset ? [["Objekt", <Link key="a" className="underline decoration-line underline-offset-4 hover:decoration-ink" href={`/inventar/objekt?id=${asset.id}`}>{asset.name}</Link>] as [string, React.ReactNode]] : []),
        ]} />
        {order.blockedReason && <p className="mt-5 text-[14.5px]"><span className="font-semibold text-danger">Blockiert:</span> {order.blockedReason}{order.waitUntil ? <span className="text-muted"> · zugesagt bis {fmtDateTime(order.waitUntil)}</span> : null}</p>}
        {firm && <FirmLine contact={firm} />}
        {order.completionSummary && <p className="mt-5 text-[14.5px]"><span className="font-semibold">Ergebnis:</span> {order.completionSummary}</p>}
        {order.reviewedById && <p className="mt-1 text-[13.5px] text-muted">Geprüft von {name(order.reviewedById)}</p>}
        {order.repeat && (
          <RepeatLine repeat={order.repeat} editable={can(me.role, "issue.triage") && order.status !== "completed" && order.status !== "cancelled"} onStop={() => void setRepeat(null)} />
        )}
        {order.evidencePhotoIds.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{order.evidencePhotoIds.map((p) => <Photo key={p} id={p} alt="Nachweisfoto" />)}</div>}
        {mayEdit && <Button variant="quiet" className={cx("-ml-3", bare && !asset ? "-my-2" : "mt-3")} onClick={() => setEditing(true)}><Icon name="edit" size={20} />Auftrag bearbeiten</Button>}
      </Card>}

      {(!bare || events.length > 0) && <Section title="Verlauf">
        <Timeline empty="Kein Verlauf."
          items={events.map((e) => ({
            id: e.id,
            title: e.action === "created" ? "Erstellt" : e.action === "edited" ? "Bearbeitet" : actionLabel[e.action as OrderAction["type"]] ?? e.action,
            meta: `${statusLabel[e.toStatus]} · ${name(e.actorId)} · ${fmtDateTime(e.createdAt)}`,
            note: e.note,
          }))} />
      </Section>}
    </>
  );
}

/** Firmen im selben Gebäude zuerst, dann alle anderen. */
/** Auftrag korrigieren (Leitung): was, wo, bis wann, wie dringend. Wer ihn macht, läuft über «Zuweisen». */
function EditOrder({ order, locations, dayEnd, onClose }: { order: WorkOrder; locations: Location[]; dayEnd: string; onClose(): void }) {
  const { repo, me, refresh } = useApp();
  const local = (iso: string | null) => (iso ? `${new Date(iso).toLocaleDateString("sv-SE")}T${new Date(iso).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" })}` : "");
  const [title, setTitle] = useState(order.title);
  const [locationId, setLocationId] = useState(order.locationId);
  const [priority, setPriority] = useState<Priority>(order.priority);
  const [at, setAt] = useState(local(order.dueAt));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const chip = (on: boolean) => cx("inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-[13.5px] font-medium transition-colors duration-[120ms]", on ? "border-primary bg-primary text-on-primary" : "border-line bg-surface hover:bg-selected");
  const save = async () => {
    setBusy(true); setError(null);
    // Unveränderter Termin bleibt auf die Sekunde gleich, damit im Verlauf nichts Falsches steht
    const dueAt = at === local(order.dueAt) ? order.dueAt : at ? new Date(at).toISOString() : null;
    const res = await repo.editOrder(order.id, order.version, { title, locationId, priority, dueAt }, me);
    setBusy(false);
    if (res.ok) { onClose(); refresh(); } else setError(res.message ?? transitionErrorLabel[res.error as TransitionError] ?? "Nicht gespeichert.");
  };
  return (
    <form className="motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void save(); }}>
      <h2 className="mb-5 font-display text-[20px] font-medium leading-tight tracking-[-0.02em]">Auftrag bearbeiten</h2>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Was ist zu tun?"><input className={cx(inputCls, "text-[16px]")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required autoFocus /></Field>
      <LocationPicker locations={locations} value={locationId} onChange={setLocationId} label="Wo?" />
      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[13.5px] font-medium">Bis wann?</legend>
        <div className="flex max-w-md flex-wrap items-center gap-2">
          <DateBox ariaLabel="Datum" className="!mb-0 min-w-0 flex-[3]" value={at.slice(0, 10)} onChange={(d) => setAt(d ? `${d}T${at.slice(11, 16) || dayEnd}` : "")} />
          <TimeBox ariaLabel="Zeit" className="!mb-0 min-w-0 flex-[2]" value={at.slice(11, 16)} onChange={(t) => at.slice(0, 10) && setAt(`${at.slice(0, 10)}T${t || dayEnd}`)} />
          {at && <button type="button" className="min-h-10 rounded-full px-3 text-[13.5px] font-semibold text-muted hover:text-ink" onClick={() => setAt("")}>Ohne Termin</button>}
        </div>
      </fieldset>
      <fieldset className="mb-6">
        <legend className="mb-1.5 text-[13.5px] font-medium">Wie dringend?</legend>
        <div className="flex flex-wrap gap-1.5">
          {(["low", "normal", "high", "critical"] as const).map((p) => (
            <button key={p} type="button" aria-pressed={priority === p} onClick={() => setPriority(p)} className={cx(chip(priority === p), p === "critical" && priority === p && "!border-danger !bg-danger !text-white dark:!text-[#0A2724]")}>{p === "critical" && <Icon name="alert" size={16} />}{priorityLabel[p]}</button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" type="submit" disabled={busy || !title.trim()}>{busy ? "Speichert …" : "Speichern"}</Button>
        <Button variant="quiet" onClick={onClose}>Abbrechen</Button>
      </div>
    </form>
  );
}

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
      <span><span className="font-semibold">{c.name}</span>{c.person ? <span className="text-muted"> · {c.person}</span> : null}{c.trade ? <span className="text-muted"> · {c.trade}</span> : null}</span>
      {c.phone && <a href={`tel:${c.phone.replace(/[^+0-9]/g, "")}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-control px-4 font-semibold hover:bg-selected"><Icon name="phone" size={16} />Anrufen <span className="tnum font-normal text-muted">{c.phone}</span></a>}
      {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{c.email}</a>}
    </p>
  );
}

/**
 * Ältere Aufträge mit «Wiederholen» (vor 1.3). Neues Wiederkehrendes entsteht unter «Wiederkehrend» (ADR 0026);
 * hier lässt sich das alte Wiederholen nur noch beenden.
 */
function RepeatLine({ repeat, editable, onStop }: { repeat: Repeat; editable: boolean; onStop(): void }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px]">
      <span className="inline-flex items-center gap-2"><Icon name="repeat" size={16} />Wiederholt sich {repeatLabel(repeat)}</span>
      {editable && <button type="button" onClick={onStop} className="min-h-11 font-semibold underline underline-offset-4">Nicht mehr wiederholen</button>}
      <Link href="/wiederkehrend/neu" className="min-h-11 content-center text-muted underline underline-offset-4">Als wiederkehrende Arbeit erfassen</Link>
    </p>
  );
}
