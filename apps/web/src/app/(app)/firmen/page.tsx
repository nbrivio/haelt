"use client";
import { useState } from "react";
import { can, type Contact, type ContactDraft, type Location } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { Sheet } from "@/components/sheet";
import { ArealInhalt, ArealKopf } from "@/components/areal-kopf";
import { Button, cx, Empty, Field, Icon, inputCls, listCls, Loading, Notice } from "@/components/ui";
import { Action } from "@/components/action";

/**
 * Fachfirmen (ADR 0021): wen man anruft, wenn die Heizung steht. Pro Firma die Gebäude, für die sie zuständig ist;
 * beim Auftrag stehen die passenden Firmen oben, «Wartet auf Firma» bringt den Auftrag zum zugesagten Termin zurück.
 */
export default function FirmenPage() {
  const { me } = useApp();
  const data = useData(async (r) => ({ contacts: await r.contacts(), locations: await r.locations(), orders: await r.orders() }));
  const [editing, setEditing] = useState<Contact | "neu" | null>(null);
  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
  const may = can(me.role, "contact.edit");
  const buildings = data.locations.filter((l) => (l.type === "building" || l.type === "zone") && !l.archivedAt);
  const waitingFor = (c: Contact) => data.orders.filter((o) => o.status === "blocked" && o.waitContactId === c.id);
  return (
    <>
      <ArealKopf current="firmen" title="Firmen" eyebrow="Fachfirmen und Ansprechpersonen"
        actions={may && <Action icon="plus" tone="lime" label="Firma erfassen" onClick={() => setEditing("neu")} />} />
      <ArealInhalt>
      {data.contacts.length === 0 ? (
        <Empty title="Noch keine Firmen" shape="02-corner" action={may && <Button variant="primary" onClick={() => setEditing("neu")}>Erste Firma erfassen</Button>}>
          Heizung, Elektriker, Lift, Turngeräte: wer wofür zuständig ist und wie man sie erreicht.
        </Empty>
      ) : (
        <ul className={listCls}>
          {data.contacts.map((c) => {
            const wait = waitingFor(c);
            const where = c.locationIds.map((id) => data.locations.find((l) => l.id === id)?.code).filter(Boolean).join(", ");
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-4">
                <span className="min-w-0 flex-1 basis-60">
                  <span className="block text-[16px] font-semibold leading-snug">{c.name}</span>
                  <span className="mt-0.5 block text-[13.5px] text-muted">{[c.person, c.trade, where ? <span key="w" className="font-mono">{where}</span> : "alle Gebäude"].filter(Boolean).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, " · ", x] : [x]), [])}</span>
                  {wait.length > 0 && <span className="mt-1 block text-[13.5px] font-semibold">{wait.length === 1 ? `1 Auftrag wartet: ${wait[0]!.title}` : `${wait.length} Aufträge warten`}</span>}
                </span>
                {c.phone && <a href={`tel:${c.phone.replace(/[^+0-9]/g, "")}`} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-[14.5px] font-semibold text-on-primary"><Icon name="phone" size={20} />Anrufen<span className="tnum font-normal opacity-75">{c.phone}</span></a>}
                {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-12 items-center rounded-full border border-control px-4 text-[14.5px] font-semibold hover:bg-selected">E-Mail</a>}
                {may && <button type="button" onClick={() => setEditing(c)} aria-label={`${c.name} bearbeiten`} className="grid h-12 w-12 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="edit" size={20} /></button>}
              </li>
            );
          })}
        </ul>
      )}
      {editing && <ContactSheet key={editing === "neu" ? "neu" : editing.id} contact={editing === "neu" ? null : editing} buildings={buildings} onClose={() => setEditing(null)} />}
      </ArealInhalt>
    </>
  );
}

function ContactSheet({ contact, buildings, onClose }: { contact: Contact | null; buildings: Location[]; onClose(): void }) {
  const { repo, me, refresh } = useApp();
  const [d, setD] = useState<ContactDraft>(() => ({
    name: contact?.name ?? "", trade: contact?.trade ?? "", person: contact?.person ?? "", phone: contact?.phone ?? "", email: contact?.email ?? "", note: contact?.note ?? "", locationIds: contact?.locationIds ?? [],
  }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const clean = (): ContactDraft => ({ ...d, trade: d.trade?.trim() || null, person: d.person?.trim() || null, phone: d.phone?.trim() || null, email: d.email?.trim() || null, note: d.note?.trim() || null });
  const save = async (archived = false) => {
    setBusy(true); setError(null);
    const res = contact ? await repo.updateContact(contact.id, contact.version, clean(), archived, me) : await repo.createContact(clean(), me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    refresh(); onClose();
  };
  const toggle = (id: string) => setD({ ...d, locationIds: d.locationIds.includes(id) ? d.locationIds.filter((x) => x !== id) : [...d.locationIds, id] });
  return (
    <Sheet title={contact ? "Firma bearbeiten" : "Firma erfassen"} onClose={onClose}
      footer={<div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy || d.name.trim().length < 2} onClick={() => void save()} className="flex-1">{busy ? "Speichert …" : "Speichern"}</Button>
        {contact && <Button variant="quiet" disabled={busy} onClick={() => { if (window.confirm(`${contact.name} entfernen? Bestehende Aufträge behalten den Verweis.`)) void save(true); }} className="!text-danger">Entfernen</Button>}
      </div>}>
      <div className="px-2 pt-2">
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Name"><input className={inputCls} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="z. B. Haustechnik Muster AG" data-autofocus /></Field>
        <Field label="Wofür" hint="freiwillig"><input className={inputCls} value={d.trade ?? ""} onChange={(e) => setD({ ...d, trade: e.target.value })} placeholder="z. B. Heizung und Lüftung, Pikett 24 h" /></Field>
        <Field label="Kontaktperson" hint="freiwillig"><input className={inputCls} value={d.person ?? ""} onChange={(e) => setD({ ...d, person: e.target.value })} maxLength={120} placeholder="z. B. Reto Muster, Servicetechniker" autoComplete="off" /></Field>
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Field label="Telefon"><input className={inputCls} type="tel" inputMode="tel" value={d.phone ?? ""} onChange={(e) => setD({ ...d, phone: e.target.value })} placeholder="071 000 00 00" /></Field>
          <Field label="E-Mail" hint="freiwillig"><input className={inputCls} type="email" inputMode="email" value={d.email ?? ""} onChange={(e) => setD({ ...d, email: e.target.value })} /></Field>
        </div>
        {buildings.length > 0 && (
          <fieldset className="mb-5">
            <legend className="mb-2 text-[14.5px] font-semibold">Zuständig für <span className="font-normal text-muted">leer = alle</span></legend>
            <div className="flex flex-wrap gap-1.5">
              {buildings.map((b) => (
                <button key={b.id} type="button" aria-pressed={d.locationIds.includes(b.id)} onClick={() => toggle(b.id)}
                  className={cx("inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold", d.locationIds.includes(b.id) ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected")}>
                  <span className="font-mono text-[12px] font-normal">{b.code}</span>{b.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <Field label="Notiz" hint="z. B. Kundennummer, Zugang"><textarea className={inputCls} rows={2} value={d.note ?? ""} onChange={(e) => setD({ ...d, note: e.target.value })} /></Field>
      </div>
    </Sheet>
  );
}
