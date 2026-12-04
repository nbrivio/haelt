"use client";
import Link from "next/link";
import { useState } from "react";
import { AreaEventDraft, type AreaEvent, type Location } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { Sheet } from "@/components/sheet";
import { Button, cx, Field, Icon, inputCls, Segmented } from "@/components/ui";

/** Anlässe (ADR 0033): leichter Belegungsplan. Gemeinsame Teile für die Seite «Anlässe» und «Start». */

export const kindLabel: Record<AreaEvent["kind"], string> = { rental: "Vermietung", school: "Schule", other: "Anderes" };

const pad = (n: number) => String(n).padStart(2, "0");
export const hm = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayKey = (iso: string) => ymd(new Date(iso));
export function dayLabel(key: string, now = new Date()) {
  const d = new Date(`${key}T12:00:00`), t = new Date(now); t.setHours(12, 0, 0, 0);
  const diff = Math.round((d.getTime() - t.getTime()) / 864e5);
  if (diff === 0) return "Heute";
  if (diff === 1) return "Morgen";
  if (diff === -1) return "Gestern";
  return d.toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });
}

/** Orte, an denen ein Anlass stattfinden kann: alles ausser dem Areal selbst, nach Code. */
export function eventPlaces(locations: Location[]) {
  return locations.filter((l) => !l.archivedAt && l.type !== "site").sort((a, b) => a.code.localeCompare(b.code, "de"));
}

/** Eine Zeile: Zeit links, was und wo, Art als ruhiges Etikett. */
export function EventLine({ e, place, onOpen, dark = false }: { e: AreaEvent; place?: Location; onOpen?(): void; dark?: boolean }) {
  const now = new Date().getTime();
  const live = new Date(e.startsAt).getTime() <= now && now < new Date(e.endsAt).getTime();
  const body = (
    <>
      <span className={cx("tnum w-[6.5rem] shrink-0 text-[13.5px] leading-tight", dark ? "text-stage-dim" : "text-muted")}>
        {live && <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-growth align-middle" aria-label="läuft" />}
        {hm(e.startsAt)}–{hm(e.endsAt)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{e.title}</span>
        <span className={cx("block truncate text-[13.5px]", dark ? "text-stage-muted" : "text-muted")}>
          {place && <><span className="font-mono text-[12.5px]">{place.code}</span> · {place.name}</>}{e.organizer ? ` · ${e.organizer}` : ""}
        </span>
      </span>
      <span className={cx("hidden shrink-0 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold sm:inline", e.kind === "rental" ? "border-primary" : "border-line text-muted")}>{kindLabel[e.kind]}</span>
    </>
  );
  const cls = "flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-selected";
  return onOpen ? <button type="button" onClick={onOpen} className={cls}>{body}</button> : <div className={cls}>{body}</div>;
}

/** Erfassen und ändern im Blatt: Titel, Art, Ort, Tag, von–bis, Veranstalter, Notiz. */
export function EventSheet({ event, locations, onClose, onDelete }: { event?: AreaEvent; locations: Location[]; onClose(): void; onDelete?(e: AreaEvent): void }) {
  const { repo, me, refresh } = useApp();
  const places = eventPlaces(locations);
  const start = event ? new Date(event.startsAt) : (() => { const d = new Date(); d.setHours(19, 0, 0, 0); return d; })();
  const end = event ? new Date(event.endsAt) : (() => { const d = new Date(start); d.setHours(21, 0, 0, 0); return d; })();
  const [title, setTitle] = useState(event?.title ?? "");
  const [kind, setKind] = useState<AreaEvent["kind"]>(event?.kind ?? "rental");
  const [placeId, setPlaceId] = useState(event?.locationId ?? places.find((p) => p.type === "building")?.id ?? "");
  const [day, setDay] = useState(ymd(start));
  const [from, setFrom] = useState(`${pad(start.getHours())}:${pad(start.getMinutes())}`);
  const [to, setTo] = useState(`${pad(end.getHours())}:${pad(end.getMinutes())}`);
  const [organizer, setOrganizer] = useState(event?.organizer ?? "");
  const [note, setNote] = useState(event?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const s = new Date(`${day}T${from}:00`);
    const e = new Date(`${day}T${to}:00`);
    // Bis vor Von: über Mitternacht
    if (e <= s) e.setDate(e.getDate() + 1);
    const draft = { title, kind, locationId: placeId, startsAt: s.toISOString(), endsAt: e.toISOString(), organizer: organizer.trim() || null, note: note.trim() || null };
    const parsed = AreaEventDraft.safeParse(draft);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Prüfen"); return; }
    setBusy(true);
    const res = event ? await repo.updateEvent(event.id, event.version, parsed.data, me) : await repo.createEvent(parsed.data, me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    refresh(); onClose();
  };
  return (
    <Sheet title={event ? "Anlass ändern" : "Neuer Anlass"} onClose={onClose}
      footer={<div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void save()} disabled={busy || !title.trim()}>{event ? "Speichern" : "Erfassen"}</Button>
        <Button variant="quiet" onClick={onClose}>Abbrechen</Button>
        {event && onDelete && <Button variant="danger" className="ml-auto" onClick={() => { onDelete(event); onClose(); }}><Icon name="trash" size={20} />Löschen</Button>}
      </div>}>
      <Field label="Was"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Training Unihockey" maxLength={80} data-autofocus /></Field>
      <div className="mb-4">
        <Segmented size="sm" label="Art" value={kind} onChange={(v) => setKind(v as AreaEvent["kind"])} options={[["rental", "Vermietung"], ["school", "Schule"], ["other", "Anderes"]] as const} />
      </div>
      <Field label="Wo">
        <select className={inputCls} value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
          {places.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
        </select>
      </Field>
      <Field label="Tag"><input type="date" className={inputCls} value={day} onChange={(e) => setDay(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Von"><input type="time" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} step={900} /></Field>
        <Field label="Bis"><input type="time" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} step={900} /></Field>
      </div>
      <Field label="Veranstalter (optional)"><input className={inputCls} value={organizer} onChange={(e) => setOrganizer(e.target.value)} placeholder="Verein, Klasse, Firma" maxLength={80} /></Field>
      <Field label="Notiz (optional)" error={error}><textarea className={cx(inputCls, "min-h-20")} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bestuhlung, Schlüssel, Licht" maxLength={500} /></Field>
      <p className="-mt-2 text-[12.5px] text-muted">Keine Telefonnummern oder Privatadressen: alle im Team sehen den Plan.</p>
    </Sheet>
  );
}

/** «Start»: was heute und in den nächsten Tagen auf dem Areal läuft. */
export function EventsPeek({ events, locations, canAdd }: { events: AreaEvent[]; locations: Location[]; canAdd: boolean }) {
  const now = new Date();
  const horizon = new Date(now); horizon.setDate(horizon.getDate() + 7);
  const soon = events.filter((e) => new Date(e.endsAt) > now && new Date(e.startsAt) < horizon).slice(0, 4);
  return (
    <section aria-labelledby="anlaesse-h" className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="anlaesse-h" className="text-[13.5px] font-semibold uppercase tracking-[0.08em] text-muted">Anlässe</h2>
        <span className="flex items-center gap-1">
          {canAdd && <Link href="/anlaesse?neu=1" className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-[13.5px] font-semibold text-muted hover:bg-selected hover:text-ink"><Icon name="plus" size={16} />Erfassen</Link>}
          <Link href="/anlaesse" className="inline-flex min-h-11 items-center gap-1 text-[13.5px] font-semibold hover:underline">Alle<Icon name="chevron-right" size={16} /></Link>
        </span>
      </div>
      {soon.length ? (
        <ul className="mt-1 border-t border-line">
          {soon.map((e, i) => (
            <li key={e.id} className="ar-in border-b border-line" style={{ animationDelay: `${i * 24}ms` }}>
              <Link href={`/anlaesse?id=${e.id}`} className="block">
                <span className="block px-3 pt-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">{dayLabel(dayKey(e.startsAt))}</span>
                <EventLine e={e} place={locations.find((l) => l.id === e.locationId)} />
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-1 border-t border-line px-1 py-4 text-[14.5px] text-muted">Diese Woche ist nichts eingetragen.</p>}
    </section>
  );
}
