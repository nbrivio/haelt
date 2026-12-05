"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { can, DEFAULT_DAY_END, dueAtFor, priorityLabel, type Priority } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { LocationPicker } from "@/components/location-select";
import { BackLink, Button, cx, Empty, Field, Icon, inputCls, Loading, Notice, PageHeader } from "@/components/ui";
import { DateBox, TimeBox } from "@/components/fields";

const chip = (on: boolean) => cx("inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors duration-[120ms]", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");
type When = "none" | "today" | "tomorrow" | "week" | "at";

/**
 * Auftrag anlegen (Leitung): geplante Arbeit, die nicht aus einer Meldung kommt. Rasen mähen jeden Montag,
 * Aula bestuhlen für den Elternabend am Donnerstag um 19 Uhr. Was, wo, wer, wann, wiederholen. Alles mit Tippen.
 */
export default function NewOrderPage() {
  const { repo, me, members, org, refresh } = useApp();
  const router = useRouter();
  const locations = useData((r) => r.locations());
  const [title, setTitle] = useState("");
  const [locationId, setLocationId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [when, setWhen] = useState<When>("none");
  const [at, setAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!locations) return <Loading />;
  if (!can(me.role, "issue.triage")) return <Empty title="Aufträge legt die Leitung an" action={<BackLink href="/auftraege">Zu den Aufträgen</BackLink>}>Etwas gesehen? Über «Melden» geht es an die Leitung.</Empty>;
  const dueAt = when === "at" ? (at ? new Date(at).toISOString() : null) : dueAtFor(when, new Date(), org.dayEnd);
  const ready = title.trim().length > 0 && !!locationId && (when !== "at" || !!at);

  const save = async () => {
    setBusy(true); setError(null);
    const res = await repo.createOrder({ title: title.trim(), locationId, assetId: null, priority, ownerId: ownerId || null, dueAt, repeat: null }, me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    refresh();
    router.push(`/auftraege/detail?id=${res.value.id}`);
  };

  return (
    <>
      <BackLink href="/auftraege">Aufträge</BackLink>
      <PageHeader title="Auftrag anlegen" />
      <form className="max-w-2xl" onSubmit={(e) => { e.preventDefault(); if (ready) void save(); }}>
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Was ist zu tun?">
          <input className={cx(inputCls, "text-[16px]")} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Aula bestuhlen, 80 Plätze" autoFocus />
        </Field>
        <div className="-mt-3 mb-5 flex flex-wrap gap-1.5" aria-label="Vorschläge">
          {["Rasen mähen", "Abfall bereitstellen", "Aula bestuhlen", "Turnhalle für Verein öffnen", "Pflanzen giessen"].map((q) => (
            <button key={q} type="button" aria-pressed={title === q} onClick={() => setTitle(q)} className={chip(title === q)}>{q}</button>
          ))}
        </div>
        <LocationPicker locations={locations} value={locationId} onChange={setLocationId} label="Wo?" />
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
          <legend className="mb-1.5 text-[13.5px] font-medium">Wann? <span className="font-normal text-muted">· Tage jeweils {org.dayEnd ?? DEFAULT_DAY_END} Uhr</span></legend>
          <div className="flex flex-wrap gap-1.5">
            {([["none", "Ohne Termin"], ["today", "Heute"], ["tomorrow", "Morgen"], ["week", "Bis Freitag"], ["at", "Datum und Zeit"]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={when === k} className={chip(when === k)} onClick={() => setWhen(k)}>{l}</button>
            ))}
          </div>
          {when === "at" && (
            <div className="mt-3 flex max-w-sm gap-2">
              <DateBox ariaLabel="Datum" className="!mb-0 min-w-0 flex-[3]" value={at.slice(0, 10)} onChange={(d) => setAt(d ? `${d}T${at.slice(11, 16) || (org.dayEnd ?? DEFAULT_DAY_END)}` : "")} min={new Date().toLocaleDateString("sv-SE")} />
              <TimeBox ariaLabel="Zeit" className="!mb-0 min-w-0 flex-[2]" value={at.slice(11, 16)} onChange={(t) => at.slice(0, 10) && setAt(`${at.slice(0, 10)}T${t || (org.dayEnd ?? DEFAULT_DAY_END)}`)} />
            </div>
          )}
        </fieldset>
        <p className="-mt-2 mb-5 text-[13.5px] text-muted">
          Wiederholt sich die Arbeit? <Link href="/wiederkehrend/neu" className="font-semibold text-ink underline underline-offset-4">Als wiederkehrende Arbeit erfassen</Link>
        </p>
        <fieldset className="mb-6">
          <legend className="mb-1.5 text-[13.5px] font-medium">Wie dringend?</legend>
          <div className="flex flex-wrap gap-1.5">
            {(["low", "normal", "high", "critical"] as const).map((p) => (
              <button key={p} type="button" aria-pressed={priority === p} onClick={() => setPriority(p)}
                className={cx(chip(priority === p), p === "critical" && priority === p && "!border-danger !bg-danger !text-white dark:!text-[#0A2724]")}>{p === "critical" && <Icon name="alert" size={16} />}{priorityLabel[p]}</button>
            ))}
          </div>
        </fieldset>
        <Button type="submit" variant="primary" disabled={!ready || busy} className="min-h-14 w-full text-[16px] sm:w-auto sm:min-w-64">{busy ? "Speichert …" : "Auftrag anlegen"}</Button>
      </form>
    </>
  );
}
