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
import { Button, Card, cx, Icon, PageHeader, Section } from "@/components/ui";

const entityLabel: Record<SyncOperation["entity"], string> = { asset: "Objekt", issue: "Meldung", workOrder: "Auftrag", attachment: "Foto", location: "Ort", controlPlan: "Kontrolle", controlRun: "Kontrolle", organization: "Team" };
const kindLabel: Record<string, string> = {
  create: "erfasst", assess: "beurteilt", dismiss: "geschlossen", link: "zu Auftrag gemacht", transition: "Status geändert",
  assign: "zugewiesen", start: "gestartet", submit: "zur Prüfung gegeben", complete: "abgeschlossen", approve: "bestätigt",
  reject: "zurückgewiesen", reopen: "wieder eröffnet", cancel: "abgebrochen", block: "blockiert", unblock: "weitergeführt",
  aliases: "Rufnamen geändert", settings: "Einstellung geändert",
};
const DAY_ENDS = ["15:00", "15:30", "16:00", "16:30", "17:00", "18:00"];
const THEMES: [ThemeChoice, string][] = [["hell", "Hell"], ["dunkel", "Dunkel"], ["system", "Wie das Gerät"]];

const choice = (on: boolean) => cx("inline-flex min-h-12 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold transition-colors duration-[120ms]",
  on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");

/** Wer im Team ist, wie dieses Gerät arbeitet, und ehrlich: was nur auf diesem Gerät liegt. */
export default function TeamPage() {
  const { members, me, repo, refresh, org, shareMode, setShareMode, handOver } = useApp();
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
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {members.filter((m) => m.active).map((m) => {
            const mine = load(m.id);
            const started = mine.filter((o) => o.status === "inProgress").length;
            return (
              <li key={m.id} className={cx("flex flex-col gap-4 rounded-lg border bg-surface p-4", m.id === me.id ? "border-2 border-primary" : "border-line")}>
                <div className="flex items-center gap-3">
                  <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-full text-[15px] font-semibold", m.id === me.id ? "bg-growth text-[#161B19]" : "bg-ground text-concrete")}>{initials(m.displayName)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-semibold">{m.displayName}{m.id === me.id && <span className="font-normal text-muted"> · du</span>}</span>
                    <span className="block text-[14px] text-muted">{roleLabel[m.role]}</span>
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line">
                  <div className="bg-surface px-3 py-2"><dd className="tnum text-[20px] font-bold leading-none">{mine.length}</dd><dt className="mt-1 text-[12px] text-muted">offen</dt></div>
                  <div className="bg-surface px-3 py-2"><dd className="tnum text-[20px] font-bold leading-none">{started}</dd><dt className="mt-1 text-[12px] text-muted">in Arbeit</dt></div>
                </dl>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Dieses Gerät">
        <Card>
          <fieldset className="mb-6">
            <legend className="mb-1 text-[15px] font-semibold">Wer nutzt es?</legend>
            <p className="mb-3 text-[14px] text-muted">Bestimmt, wann a—real fragt «Wer arbeitet?».</p>
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Wer nutzt das Gerät">
              {SHARE_MODES.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={shareMode === m.id} onClick={() => setShareMode(m.id)}
                  className={cx("flex min-h-16 flex-col items-start justify-center rounded-md border px-4 py-2.5 text-left transition-colors duration-[120ms]",
                    shareMode === m.id ? "border-2 border-primary bg-selected" : "border-control bg-surface hover:bg-selected")}>
                  <span className="flex items-center gap-1.5 font-semibold">{shareMode === m.id && <Icon name="check" size={16} />}{m.label}</span>
                  <span className="text-[13px] text-muted">{m.hint}</span>
                </button>
              ))}
            </div>
            <Button variant="quiet" className="-ml-3 mt-2" onClick={handOver}><Icon name="users" size={20} />Gerät jetzt übergeben</Button>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-[15px] font-semibold">Darstellung</legend>
            <p className="mb-3 text-[14px] text-muted">Dunkel blendet weniger, zum Beispiel am frühen Morgen. Gilt nur für dieses Gerät.</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Darstellung">
              {THEMES.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={theme === k} onClick={() => setTheme(k)} className={choice(theme === k)}>{l}</button>)}
            </div>
          </fieldset>
        </Card>
      </Section>

      <Section title="Arbeitstag">
        <Card>
          <p className="mb-1 text-[15px] font-semibold">Tagesende für Termine</p>
          <p className="mb-3 text-[14px] text-muted">«Heute», «Morgen» und «Bis Freitag» sind um diese Zeit fällig. So wird «überfällig» sichtbar, solange noch jemand da ist.</p>
          {lead ? (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tagesende">
              {DAY_ENDS.map((t) => <button key={t} type="button" role="radio" aria-checked={dayEnd === t} onClick={() => void setDayEnd(t)} className={cx(choice(dayEnd === t), "tnum")}>{t}</button>)}
            </div>
          ) : <p className="tnum text-[20px] font-bold">{dayEnd} Uhr <span className="text-[14px] font-normal text-muted">· ändert die Leitung</span></p>}
          {dayError && <p role="alert" className="mt-2 text-[14px] font-medium text-danger">{dayError}</p>}
        </Card>
      </Section>

      <Section title="Rückmeldungen zur Version 0.9" aside={notes.length ? `${notes.length}` : undefined}>
        <Card>
          <p className="mb-4 text-[15px]">Was stört, fehlt oder gefällt: direkt hier festhalten. Die Rückmeldungen bleiben auf diesem Gerät, bis ihr sie teilt.</p>
          <div className="mb-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setWriting(true)}><Icon name="message" size={20} />Rückmeldung geben</Button>
            {notes.length > 0 && <Button onClick={() => void share()}><Icon name="export" size={20} />{copied ? "Kopiert" : "Alle teilen oder kopieren"}</Button>}
          </div>
          {notes.length > 0 && (
            <>
              <ol className="max-h-80 overflow-auto rounded-md border border-line">
                {notes.map((n) => (
                  <li key={n.id} className="border-t border-line px-3 py-2.5 first:border-t-0">
                    <p className="text-[13px] text-muted">{n.kind ? `${feedbackKindLabel[n.kind]} · ` : ""}{n.person} · {fmtWhen(n.at)} · <span className="font-mono">{n.page}</span></p>
                    <p className="text-[15px]">{n.text}</p>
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

      <Section title="Nur auf diesem Gerät" aside={pending.length ? `${pending.length} Änderungen` : undefined}>
        <Card>
          <p className="mb-4 flex gap-2 text-[15px]">
            <Icon name="offline" size={20} className="mt-0.5 shrink-0 text-muted" />
            <span>Es ist noch kein Server verbunden. Alles, was ihr erfasst, liegt sicher auf diesem Gerät und wird übertragen, sobald die Verbindung steht. Niemand sonst sieht es bis dahin.</span>
          </p>
          {pending.length === 0 ? <p className="text-[15px] text-muted">Keine offenen Änderungen.</p> : (
            <ol className="max-h-72 overflow-auto rounded-md border border-line">
              {pending.slice().reverse().map((o) => (
                <li key={o.clientOperationId} className="flex items-center gap-3 border-t border-line px-3 py-2 text-[14px] first:border-t-0">
                  <span className="min-w-0 flex-1 truncate">{entityLabel[o.entity]} {kindLabel[o.kind.split(":").at(-1) ?? o.kind] ?? "geändert"}</span>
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
            <p className="mb-3 text-[15px]">Das Team wird auf diesem Gerät simuliert. Personen wechselst du oben rechts. Eigene Konten mit PIN kommen mit dem Server.</p>
            <Button variant="quiet" className="-ml-3 !text-danger"
              onClick={async () => { if (window.confirm("Alle Demo-Änderungen auf diesem Gerät löschen? Das lässt sich nicht rückgängig machen.")) { await repo.resetDemo(); refresh(); } }}>
              Demo-Daten zurücksetzen
            </Button>
          </Card>
        </Section>
      )}
      <p className="tnum pb-4 text-[13px] text-muted">a—real {APP_VERSION}</p>
      {writing && <FeedbackSheet onClose={() => setWriting(false)} />}
    </>
  );
}
