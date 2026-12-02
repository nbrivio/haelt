"use client";
import { useEffect, useState } from "react";
import { can, DEFAULT_DAY_END, roleLabel } from "@a-real/domain";
import type { SyncOperation } from "@a-real/data";
import { useApp, useData } from "@/lib/app";
import { SHARE_MODES } from "@/lib/device";
import { clearFeedback, feedbackKindLabel, feedbackText, readFeedback, type FeedbackNote } from "@/lib/feedback";
import { fmtWhen } from "@/lib/format";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { APP_VERSION } from "@/lib/version";
import { isTerminal } from "@/components/order-row";
import { initials } from "@/components/shell";
import { FeedbackSheet } from "@/components/feedback";
import { Button, Card, cx, Icon, listCls, Notice, PageHeader, Section } from "@/components/ui";
import { Sheet } from "@/components/sheet";
import { fmtDate } from "@/lib/format";
import { isAbsent, type Absence } from "@a-real/domain";

/** Was eine Operation war, in einem kurzen Satz. */
const opLabel = (o: SyncOperation): string => {
  const c = o.command;
  if (c.type === "order.transition") return `Auftrag: ${({ assign: "zugewiesen", start: "gestartet", block: "blockiert", unblock: "weitergeführt", submit: "zur Prüfung gegeben", complete: "abgeschlossen", approve: "Prüfung bestätigt", reject: "zurückgewiesen", reopen: "wieder eröffnet", cancel: "abgebrochen" } as const)[c.action.type]}`;
  return ({
    "site.create": "Areal eingerichtet", "location.aliases": "Rufnamen geändert", "location.reportToken": "QR für Meldungen geändert", "org.settings": "Einstellung geändert",
    "asset.create": "Objekt erfasst", "asset.assess": "Zustand beurteilt", "asset.life": "Anschaffung geändert", "photo.add": "Foto",
    "issue.create": "Meldung erfasst", "issue.dismiss": "Meldung geschlossen", "issue.convert": "Auftrag aus Meldung", "order.create": "Auftrag angelegt", "order.repeat": "Wiederholen geändert",
    "control.planCreate": "Kontrolle angelegt", "control.complete": "Kontrolle durchgeführt", "contact.create": "Firma erfasst", "contact.update": "Firma geändert",
    "stock.create": "Material erfasst", "stock.edit": "Material geändert", "stock.move": "Material entnommen oder ergänzt", "stock.count": "Material gezählt",
    "absence.create": "Abwesenheit erfasst", "absence.end": "Abwesenheit beendet",
  } as Record<string, string>)[c.type] ?? "Änderung";
};
const reasonLabel: Record<string, string> = {
  conflict: "Jemand anderes hat dasselbe inzwischen geändert.", forbidden: "Dafür fehlt die Berechtigung.", notFound: "Den Eintrag gibt es auf dem Server nicht (mehr).",
  validation: "Die Angaben waren unvollständig.", invalidTransition: "Der Schritt passt nicht mehr zum Stand des Auftrags.", notAllowed: "Dafür fehlt die Berechtigung.",
  ownerInactive: "Die Person ist nicht mehr aktiv.", evidenceRequired: "Es fehlte das Foto als Nachweis.", independentReviewRequired: "Die Prüfung muss eine andere Person machen.",
};
const DAY_ENDS = ["15:00", "15:30", "16:00", "16:30", "17:00", "18:00"];
const THEMES: [ThemeChoice, string][] = [["hell", "Hell"], ["dunkel", "Dunkel"], ["system", "Wie das Gerät"]];

const choice = (on: boolean) => cx("inline-flex min-h-12 items-center gap-2 rounded-full border px-4 text-[14.5px] font-semibold transition-colors duration-[120ms]",
  on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");

/** Wer im Team ist, wie dieses Gerät arbeitet, und ehrlich: was nur auf diesem Gerät liegt. */
export default function TeamPage() {
  const { members, me, repo, refresh, org, shareMode, setShareMode, handOver, team, sync, syncNow, acknowledgeRejected } = useApp();
  const data = useData(async (r) => ({ outbox: await r.outbox(), orders: await r.orders() }));
  const [theme, setTheme] = useTheme();
  const [notes, setNotes] = useState<FeedbackNote[]>([]);
  const [writing, setWriting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dayError, setDayError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setNotes(readFeedback()); }, [writing]);
  const pending = (data?.outbox ?? []).filter((o) => o.status === "pending");
  const load = (id: string) => (data?.orders ?? []).filter((o) => o.ownerId === id && !isTerminal(o));
  const lead = can(me.role, "site.configure");
  const dayEnd = org.dayEnd ?? DEFAULT_DAY_END;

  const setDayEnd = async (v: string) => {
    setDayError(null);
    const res = await repo.updateOrg({ dayEnd: v }, me);
    if (res.ok) refresh(); else setDayError(res.message ?? "Das hat nicht geklappt.");
  };
  const share = async () => {
    const text = feedbackText(notes);
    try {
      if (navigator.share) { await navigator.share({ title: `a—real ${APP_VERSION}: Rückmeldungen`, text }); return; }
    } catch { /* abgebrochen: auf Kopieren ausweichen */ }
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2400); } catch { /* ohne Zwischenablage */ }
  };

  return (
    <>
      <PageHeader title="Team und Gerät" eyebrow={org.name} />

      <Section title="Personen" aside={`${members.filter((m) => m.active).length}`}>
        <ul className={listCls}>
          {members.filter((m) => m.active).map((m) => {
            const mine = load(m.id);
            const started = mine.filter((o) => o.status === "inProgress").length;
            return (
              <li key={m.id} className="flex items-center gap-4 px-3 py-4">
                <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-full text-[14.5px] font-semibold", m.id === me.id ? "bg-lime text-[#0A2724]" : "bg-surface-2 text-ink")}>{initials(m.displayName)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold leading-snug">{m.displayName}{m.id === me.id && <span className="font-normal text-muted"> · du</span>}</span>
                  <span className="block text-[13.5px] text-muted">{roleLabel[m.role]}</span>
                </span>
                <dl className="flex shrink-0 gap-6 text-right">
                  <div><dd className="tnum font-display text-[29px] font-light leading-none">{mine.length}</dd><dt className="mt-1 text-[12.5px] text-muted">offen</dt></div>
                  <div><dd className="tnum font-display text-[29px] font-light leading-none">{started}</dd><dt className="mt-1 text-[12.5px] text-muted">in Arbeit</dt></div>
                </dl>
              </li>
            );
          })}
        </ul>
      </Section>

      {lead && <Absences />}

      <Section title="Dieses Gerät">
        <Card>
          <fieldset className={cx("mb-6", team && "hidden")}>
            <legend className="mb-3 text-[14.5px] font-semibold">Nutzung</legend>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Wer nutzt das Gerät">
              {SHARE_MODES.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={shareMode === m.id} onClick={() => setShareMode(m.id)}
                  className={cx("flex min-h-20 flex-col items-start justify-center rounded-lg px-4 py-3 text-left transition-colors duration-[120ms]",
                    shareMode === m.id ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-selected")}>
                  <span className="flex items-center gap-1.5 font-display text-[19px] font-medium leading-tight tracking-[-0.02em]">{shareMode === m.id && <Icon name="check" size={20} />}{m.label}</span>
                  <span className={cx("mt-0.5 text-[12.5px]", shareMode !== m.id && "text-muted")}>{m.hint}</span>
                </button>
              ))}
            </div>
            {!team && <Button variant="quiet" className="-ml-3 mt-2" onClick={handOver}><Icon name="users" size={20} />Gerät übergeben</Button>}
          </fieldset>
          <fieldset>
            <legend className="mb-3 text-[14.5px] font-semibold">Darstellung</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Darstellung">
              {THEMES.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={theme === k} onClick={() => setTheme(k)} className={choice(theme === k)}>{l}</button>)}
            </div>
          </fieldset>
        </Card>
      </Section>

      <Section title="Arbeitstag">
        <Card>
          <p className="mb-1 text-[14.5px] font-semibold">Tagesende</p>
          <p className="mb-3 text-[13.5px] text-muted">Termine «Heute», «Morgen» und «Bis Freitag» sind um diese Zeit fällig.</p>
          {lead ? (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tagesende">
              {DAY_ENDS.map((t) => <button key={t} type="button" role="radio" aria-checked={dayEnd === t} onClick={() => void setDayEnd(t)} className={cx(choice(dayEnd === t), "tnum")}>{t}</button>)}
            </div>
          ) : <p className="tnum font-display text-[29px] font-light leading-none">{dayEnd} <span className="font-sans text-[13.5px] font-normal text-muted">ändert die Leitung</span></p>}
          {dayError && <p role="alert" className="mt-2 text-[13.5px] font-medium text-danger">{dayError}</p>}
        </Card>
      </Section>

      <Section title="Rückmeldungen" aside={notes.length ? `${notes.length}` : undefined}>
        <Card>
          <p className="mb-4 text-[14.5px]">Bleiben auf diesem Gerät, bis ihr sie teilt.</p>
          <div className="mb-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setWriting(true)}><Icon name="message" size={20} />Rückmeldung geben</Button>
            {notes.length > 0 && <Button onClick={() => void share()}><Icon name="export" size={20} />{copied ? "Kopiert" : "Teilen"}</Button>}
          </div>
          {notes.length > 0 && (
            <>
              <ol className="max-h-80 overflow-auto border-y border-line">
                {notes.map((n) => (
                  <li key={n.id} className="border-t border-line py-2.5 first:border-t-0">
                    <p className="text-[12.5px] text-muted">{n.kind ? `${feedbackKindLabel[n.kind]} · ` : ""}{n.person} · {fmtWhen(n.at)} · <span className="font-mono">{n.page}</span></p>
                    <p className="text-[14.5px]">{n.text}</p>
                  </li>
                ))}
              </ol>
              <Button variant="quiet" className="-ml-3 mt-2 !text-danger"
                onClick={() => { if (window.confirm("Alle Rückmeldungen auf diesem Gerät löschen? Vorher teilen oder kopieren.")) { clearFeedback(); setNotes([]); } }}>
                Liste leeren
              </Button>
            </>
          )}
        </Card>
      </Section>

      <Section title={team ? "Abgleich" : "Nur auf diesem Gerät"} aside={pending.length ? `${pending.length} offen` : undefined}>
        <Card>
          <span id="abgleich" />
          {team ? (
            <div className="mb-4 flex flex-wrap items-center gap-3 text-[14.5px]">
              <span className="min-w-0 flex-1">{sync?.phase === "offline" ? "Kein Netz. Änderungen bleiben auf dem Gerät und gehen beim nächsten Abgleich." : sync?.lastSyncAt ? `Zuletzt abgeglichen ${fmtWhen(sync.lastSyncAt)}.` : "Noch nicht abgeglichen."}</span>
              <Button onClick={syncNow} disabled={sync?.phase === "syncing"}><Icon name="sync" size={20} />{sync?.phase === "syncing" ? "Läuft …" : "Jetzt abgleichen"}</Button>
            </div>
          ) : (
            <p className="mb-4 flex gap-2 text-[14.5px]">
              <Icon name="offline" size={20} className="mt-0.5 shrink-0 text-muted" />
              <span>Demo: kein Server verbunden. Alles liegt nur auf diesem Gerät.</span>
            </p>
          )}
          {team && (sync?.rejected.length ?? 0) > 0 && (
            <div className="mb-5 rounded-md border border-danger/40 p-4">
              <p className="mb-2 font-semibold">Nicht übernommen</p>
              <p className="mb-3 text-[13.5px] text-muted">Das Gerät zeigt jetzt den Stand des Servers. Prüf kurz, ob du etwas nochmals machen musst.</p>
              <ol className="border-y border-line">
                {sync!.rejected.map((o) => (
                  <li key={o.clientOperationId} className="border-t border-line py-2.5 text-[13.5px] first:border-t-0">
                    <span className="block font-semibold">{opLabel(o)} <span className="tnum font-normal text-muted">· {fmtWhen(o.createdAt)}</span></span>
                    <span className="block text-muted">{reasonLabel[o.error ?? ""] ?? "Der Server hat die Änderung abgelehnt."}</span>
                  </li>
                ))}
              </ol>
              <Button className="mt-3" onClick={acknowledgeRejected}>Verstanden</Button>
            </div>
          )}
          {pending.length === 0 ? <p className="text-[14.5px] text-muted">{team ? "Alles abgeglichen." : "Keine offenen Änderungen."}</p> : (
            <ol className="max-h-72 overflow-auto border-y border-line">
              {pending.slice().reverse().map((o) => (
                <li key={o.clientOperationId} className="flex items-center gap-3 border-t border-line py-2.5 text-[13.5px] first:border-t-0">
                  <span className="min-w-0 flex-1 truncate">{opLabel(o)}</span>
                  <span className="tnum shrink-0 text-muted">{fmtWhen(o.createdAt)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </Section>

      {org.isDemo && (
        <Section title="Demo">
          <Card className="bg-surface-2">
            <p className="mb-3 text-[14.5px]">Team und Daten sind erfunden.</p>
            <Button variant="quiet" className="-ml-3 !text-danger"
              onClick={async () => { if (window.confirm("Alle Demo-Änderungen auf diesem Gerät löschen? Das lässt sich nicht rückgängig machen.")) { await repo.resetDemo(); refresh(); } }}>
              Demo-Daten zurücksetzen
            </Button>
          </Card>
        </Section>
      )}
      <p className="tnum pb-4 text-[12.5px] text-muted">a—real {APP_VERSION}</p>
      {writing && <FeedbackSheet onClose={() => setWriting(false)} />}
    </>
  );
}

/**
 * Abwesenheit mit Stellvertretung (ADR 0023): Ferien oder krank. Beim Erfassen gehen die offenen Aufträge an die Vertretung;
 * der Verlauf hält fest, von wem. Die Vertretung sieht in «Offen», für wen sie arbeitet.
 */
function Absences() {
  const { members, me, repo, refresh } = useApp();
  const list = useData((r) => r.absences());
  const [open, setOpen] = useState(false);
  const now = new Date();
  const name = (id: string) => members.find((m) => m.id === id)?.displayName ?? "–";
  const current = (list ?? []).filter((a) => !a.endedAt && new Date(a.endsAt) > now);
  const end = async (a: Absence) => { const r = await repo.endAbsence(a.id, a.version, me); if (r.ok) refresh(); };
  return (
    <Section title="Abwesenheiten" aside={<button type="button" onClick={() => setOpen(true)} className="font-semibold text-ink underline underline-offset-4">Erfassen</button>}>
      {current.length === 0 ? <p className="px-3 text-[14.5px] text-muted">Niemand abwesend. Bei Ferien oder Krankheit gehen die offenen Aufträge mit einem Schritt an die Vertretung.</p> : (
        <ul className={listCls}>
          {current.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{name(a.memberId)} <span className="font-normal text-muted">→ {name(a.deputyId)}</span></span>
                <span className="block text-[13.5px] text-muted">{isAbsent(a, now) ? "abwesend" : "ab " + fmtDate(a.startsAt)} bis {fmtDate(a.endsAt)}{a.orderIds.length ? ` · ${a.orderIds.length} ${a.orderIds.length === 1 ? "Auftrag übergeben" : "Aufträge übergeben"}` : ""}{a.note ? ` · ${a.note}` : ""}</span>
              </span>
              <Button variant="quiet" onClick={() => void end(a)}>Zurück</Button>
            </li>
          ))}
        </ul>
      )}
      {open && <AbsenceSheet onClose={() => setOpen(false)} />}
    </Section>
  );
}

function AbsenceSheet({ onClose }: { onClose(): void }) {
  const { members, me, repo, refresh } = useApp();
  const people = members.filter((m) => m.active);
  const [who, setWho] = useState("");
  const [deputy, setDeputy] = useState("");
  const [span, setSpan] = useState<"week" | "1w" | "2w" | "custom">("1w");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const endsAt = (() => {
    const d = new Date(); d.setHours(23, 59, 0, 0);
    if (span === "week") d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    else if (span === "1w") d.setDate(d.getDate() + 7);
    else if (span === "2w") d.setDate(d.getDate() + 14);
    else if (until) return new Date(`${until}T23:59:00`).toISOString();
    else return null;
    return d.toISOString();
  })();
  const chip = (on: boolean) => cx("inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13.5px] font-semibold", on ? "border-primary bg-primary text-on-primary" : "border-control hover:bg-selected");
  const save = async () => {
    setError(null);
    if (!endsAt) return;
    const r = await repo.createAbsence({ memberId: who, deputyId: deputy, startsAt: new Date().toISOString(), endsAt, note: note.trim() || null }, me);
    if (!r.ok) { setError(r.message ?? "Nicht gespeichert."); return; }
    refresh();
    setDone(r.value.orderIds.length ? `${r.value.orderIds.length} ${r.value.orderIds.length === 1 ? "offener Auftrag ging" : "offene Aufträge gingen"} an ${members.find((m) => m.id === deputy)?.displayName}.` : "Keine offenen Aufträge zu übergeben.");
  };
  return (
    <Sheet title="Abwesenheit erfassen" onClose={onClose}
      footer={done ? <Button variant="primary" className="w-full" onClick={onClose}>Fertig</Button> : <Button variant="primary" className="w-full" disabled={!who || !deputy || who === deputy || !endsAt} onClick={() => void save()}>Erfassen und übergeben</Button>}>
      <div className="px-2 pt-2">
        {done ? <p className="py-4 text-[16px]">{done}</p> : (
          <>
            {error && <Notice tone="danger">{error}</Notice>}
            <p className="mb-2 text-[14.5px] font-semibold">Wer ist abwesend?</p>
            <div className="mb-5 flex flex-wrap gap-1.5">{people.map((m) => <button key={m.id} type="button" aria-pressed={who === m.id} className={chip(who === m.id)} onClick={() => { setWho(m.id); if (deputy === m.id) setDeputy(""); }}>{m.displayName}</button>)}</div>
            <p className="mb-2 text-[14.5px] font-semibold">Wer vertritt?</p>
            <div className="mb-5 flex flex-wrap gap-1.5">{people.filter((m) => m.id !== who).map((m) => <button key={m.id} type="button" aria-pressed={deputy === m.id} className={chip(deputy === m.id)} onClick={() => setDeputy(m.id)}>{m.displayName}</button>)}</div>
            <p className="mb-2 text-[14.5px] font-semibold">Bis wann?</p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {([["week", "Bis Freitag"], ["1w", "1 Woche"], ["2w", "2 Wochen"], ["custom", "Datum"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={span === k} className={chip(span === k)} onClick={() => setSpan(k)}>{l}</button>)}
            </div>
            {span === "custom" && <input type="date" className="mb-3 block min-h-12 rounded-md border border-control bg-surface px-3" value={until} onChange={(e) => setUntil(e.target.value)} aria-label="Bis" />}
            <input className="mb-2 block min-h-12 w-full rounded-md border border-control bg-surface px-3" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz, freiwillig (z. B. Ferien)" />
            <p className="text-[12.5px] text-muted">Offene Aufträge gehen jetzt an die Vertretung. Nach der Rückkehr bleiben sie dort; bei Bedarf neu zuweisen.</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
