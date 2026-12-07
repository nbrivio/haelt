"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { can, roleLabel } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { authConfigured, signOut } from "@/lib/auth";
import { chooseDemo } from "@/lib/remote";
import { fmtWhen } from "@/lib/format";
import { CommandProvider, useCommand } from "./command";
import { FeedbackSheet } from "./feedback";
import { OfflineBar, OfflineReady } from "./offline";
import { Sheet } from "./sheet";
import { cx, Icon, Segmented } from "./ui";
import { useTheme } from "@/lib/theme";
import { initials } from "./who";

export { initials };

/**
 * Rahmen (ADR 0016): tiefgrüner Kopf mit Wortmarke, Navigation als Text ab Tablet, Leiste mit Melden in der Mitte auf dem Handy.
 * «Start» und «Offen» füllen die ganze Breite, alle anderen Seiten stehen auf Papier (ADR 0028).
 */
export function Shell({ children }: { children: ReactNode }) {
  // Ohne Schrägstrich am Ende vergleichen (Export mit trailingSlash).
  const path = usePathname().replace(/(.)\/$/, "$1");
  const home = path === "/";
  // Checkliste vor Ort: ganze Fläche, keine Leiste. Die Antworten bleiben beim Verlassen erhalten.
  const run = path === "/kontrollen/durchfuehren";
  return (
    <CommandProvider>
      <OfflineReady />
      <Layer home={home} bleed={home || path === "/offen" || arealBleed(path) || run}>{children}</Layer>
      {!run && <Dock home={home} />}
    </CommandProvider>
  );
}

/** Was auf eine Handlung von mir wartet. Leitung: neue Meldungen und Prüfungen; sonst: mir zugewiesen, nicht begonnen. */
function useWaiting() {
  const { me } = useApp();
  return useData(async (r) => {
    const [issues, orders] = await Promise.all([r.issues(), r.orders()]);
    return me.role === "lead"
      ? issues.filter((i) => i.status === "new").length + orders.filter((o) => o.status === "review").length
      : orders.filter((o) => o.ownerId === me.id && o.status === "assigned").length;
  }, [me.id, me.role]);
}
function useWhere(home: boolean) {
  // Ohne Schrägstrich am Ende vergleichen (Export mit trailingSlash).
  const path = usePathname().replace(/(.)\/$/, "$1");
  return {
    home,
    // «Offen» ist die einzige Arbeitsliste (ADR 0029): Aufträge, Meldungen, Kontrollen und wiederkehrende Arbeit gehören dazu
    open: path === "/offen" || path.startsWith("/auftraege") || path.startsWith("/meldungen/detail") || path.startsWith("/kontrollen") || path.startsWith("/wiederkehrend"),
    scan: path.startsWith("/scan"),
    areal: (path.startsWith("/areal") && !path.startsWith("/areal/verwalten") && !path.startsWith("/areal/qr")) || path.startsWith("/inventar") || path.startsWith("/lager") || path.startsWith("/anlaesse") || path.startsWith("/firmen"),
    report2: path.startsWith("/auswertung") || path.startsWith("/export"),
    report: path === "/meldungen/neu",
  };
}

/** Kopf und Rahmen. */
function Layer({ children, home, bleed }: { children: ReactNode; home: boolean; bleed: boolean }) {
  const { org } = useApp();
  const { open } = useCommand();
  const at = useWhere(home);
  const waiting = useWaiting();
  const report = can(useApp().me.role, "report.view");
  // Hyperlocal: a—real | Name des Areals (eingerichtetes Areal vor der Demo-Anlage)
  const site = useData(async (r) => {
    const sites = (await r.locations()).filter((l) => l.type === "site" && !l.archivedAt);
    return (sites.find((s) => s.geoSource === "gwr") ?? sites[0])?.name;
  });
  const link = (on: boolean) => cx("inline-flex min-h-11 items-center gap-2 transition-colors duration-[120ms]", on ? "text-lime" : "text-stage-muted hover:text-stage-text");
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 bg-stage text-stage-text print:hidden">
        <div className="flex h-14 items-center gap-3 px-4 md:h-16 md:gap-3 md:px-6 lg:gap-8 lg:px-12">
          <Lockup org={site ?? org.name} demo={org.isDemo} />
          <nav aria-label="Hauptnavigation" className="hidden gap-3 text-[14.5px] md:flex lg:gap-7">
            <Link href="/" aria-current={at.home ? "page" : undefined} className={link(at.home)}>Start</Link>
            <Link href="/offen" aria-current={at.open ? "page" : undefined} aria-label={`Aufgaben${waiting ? `, ${waiting} warten auf dich` : ""}`} className={link(at.open)}>
              Aufgaben{!!waiting && <span key={waiting} className="ar-pop tnum grid h-5 min-w-5 place-items-center rounded-full bg-lime px-1 text-[12px] font-semibold text-on-lime" aria-hidden>{waiting}</span>}
            </Link>
            <Link href="/areal" aria-current={at.areal ? "page" : undefined} className={link(at.areal)}>Areal</Link>
            <Link href="/scan" aria-current={at.scan ? "page" : undefined} className={link(at.scan)}>Scannen</Link>
            {report && <Link href="/auswertung" aria-current={at.report2 ? "page" : undefined} className={link(at.report2)}>Bericht</Link>}
          </nav>
          <button type="button" onClick={() => open()} aria-label="Suchen und springen" title="Suchen und springen (⌘K)" className="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full border border-stage-line hover:bg-stage-2"><Icon name="search" size={20} /></button>
          <Link href="/meldungen/neu" aria-current={at.report ? "page" : undefined} className="hidden min-h-11 items-center gap-2 rounded-full bg-lime px-5 text-[14.5px] font-semibold text-on-lime transition-colors duration-[120ms] hover:bg-lime-hover md:inline-flex">
            <Icon name="plus" size={20} />Melden
          </Link>
          <Profile />
        </div>
        <OfflineBar />
        <SyncNotice />
      </header>
      {/* Papierseiten blenden weich über; dunkle Seiten nicht, sonst blitzt das Papier durch (ADR 0032) */}
      <main key={usePathname()} className={bleed ? "pb-0" : "ar-page mx-auto w-full max-w-6xl px-4 pb-28 pt-5 md:px-6 lg:px-8 md:pb-16 md:pt-8"}>{children}</main>
    </div>
  );
}

/** Vom Server abgelehnte Änderungen: ruhig, aber nicht übersehbar. Ein Tipp führt zur Liste mit Grund. */
function SyncNotice() {
  const { sync } = useApp();
  const n = sync?.rejected.length ?? 0;
  if (!n) return null;
  return (
    <p role="alert" className="flex min-h-10 items-center justify-center gap-2 border-b border-stage-line bg-stage-2 px-4 text-[13.5px] print:hidden">
      <span className="h-2 w-2 rounded-full bg-hazard" aria-hidden />
      {n === 1 ? "Eine Änderung hat der Server nicht übernommen." : `${n} Änderungen hat der Server nicht übernommen.`}
      <Link href="/team#abgleich" className="font-semibold underline underline-offset-4">Ansehen</Link>
    </p>
  );
}

/** a—real | Areal: Masterlogo unverändert, Ortsname in Standardschrift, getrennt durch eine Linie. */
export function Lockup({ org, demo }: { org: string; demo: boolean }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-3 xl:min-w-0 xl:shrink" aria-label={`a—real, ${org}. Zum Start`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logos/wordmark-concrete.svg" alt="" width={96} height={27} className="shrink-0" />
      <span className="hidden h-6 w-px shrink-0 bg-stage-line xl:block" aria-hidden />
      <span className="hidden truncate text-[14.5px] text-stage-muted xl:block">{org}</span>
      {demo && <span className="shrink-0 rounded-sm border border-stage-line px-1.5 py-0.5 text-[11px] font-medium text-stage-muted">Demo</span>}
    </Link>
  );
}

/**
 * Person oben rechts: zeigt immer, wer arbeitet. Ein Tipp öffnet Wechseln, Gerät übergeben und Rückmeldung.
 */
export function Profile({ className }: { className?: string }) {
  const { me, members, switchUser, handOver, team, sync, org } = useApp();
  const [open, setOpen] = useState<"menu" | "feedback" | null>(null);
  const pending = useData(async (r) => (await r.outbox()).filter((o) => o.status === "pending").length);
  const n = pending ?? 0;
  // Echtes Team: jede Person arbeitet mit dem eigenen Konto (Wechsel auf geteilten Geräten folgt mit der PIN).
  const others = team ? [] : members.filter((m) => m.active && m.id !== me.id);
  return (
    <>
      <button type="button" onClick={() => setOpen("menu")} aria-haspopup="dialog"
        className={cx("flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-stage-line py-1 pl-1 pr-1 text-stage-text transition-colors hover:bg-stage-2 sm:max-md:pr-3 lg:pr-3", className)}
        aria-label={`Du arbeitest als ${me.displayName}, ${roleLabel[me.role]}.${n ? ` ${n} ${n === 1 ? "Änderung liegt" : "Änderungen liegen"} nur auf diesem Gerät.` : ""} Person wechseln oder Gerät übergeben`}>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-stage-2 text-[12.5px] font-semibold">{initials(me.displayName)}</span>
        <span className="hidden max-w-[9rem] truncate text-[13.5px] font-semibold sm:max-md:block lg:block">{me.displayName}</span>
        {n > 0 && <span className="hidden items-center gap-1 border-l border-stage-line pl-2 text-[12.5px] font-medium text-stage-muted md:flex"><Icon name="offline" size={16} /><span className="tnum">{n}</span></span>}
      </button>
      {open === "menu" && (
        <Sheet title="Wer arbeitet" onClose={() => setOpen(null)}>
          <div className="flex items-center gap-3 rounded-md bg-selected px-3 py-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-lime text-[14.5px] font-semibold text-on-lime">{initials(me.displayName)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{me.displayName}</span>
              <span className="block text-[13.5px] text-muted">{roleLabel[me.role]} · {team ? org.name : "arbeitet gerade"}</span>
            </span>
          </div>
          {team && sync && (
            <p className="mt-2 flex items-center gap-2 px-3 text-[13.5px] text-muted" role="status">
              <span className={cx("h-2 w-2 rounded-full", sync.phase === "offline" ? "bg-muted" : sync.phase === "error" || sync.rejected.length ? "bg-danger" : "bg-lime")} aria-hidden />
              {sync.phase === "syncing" ? "Wird abgeglichen …" : sync.phase === "offline" ? "Kein Netz, Änderungen bleiben auf dem Gerät" : sync.pending ? `${sync.pending} ${sync.pending === 1 ? "Änderung wartet" : "Änderungen warten"} auf den Abgleich` : sync.lastSyncAt ? `Abgeglichen ${fmtWhen(sync.lastSyncAt)}` : "Noch nicht abgeglichen"}
            </p>
          )}
          {others.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-4 text-[12px] font-semibold text-muted">Wechseln zu</p>
              <ul>
                {others.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => { setOpen(null); switchUser(m.id); }} className="flex min-h-14 w-full items-center gap-3 rounded-md px-3 text-left hover:bg-selected">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-stage text-[12.5px] font-semibold text-stage-text">{initials(m.displayName)}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.displayName}</span><span className="block text-[12.5px] text-muted">{roleLabel[m.role]}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-3 grid gap-1 border-t border-line pt-3">
            {!team && <button type="button" onClick={() => { setOpen(null); handOver(); }} className="flex min-h-12 items-center gap-3 rounded-md px-3 text-left font-semibold hover:bg-selected">
              <Icon name="users" size={20} />Gerät übergeben
            </button>}
            <ThemeRow />
            <button type="button" onClick={() => setOpen("feedback")} className="flex min-h-12 items-center gap-3 rounded-md px-3 text-left font-semibold hover:bg-selected">
              <Icon name="message" size={20} />Rückmeldung geben
            </button>
            {can(me.role, "report.view") && <Link href="/auswertung" onClick={() => setOpen(null)} className="flex min-h-12 items-center gap-3 rounded-md px-3 font-semibold hover:bg-selected md:hidden"><Icon name="report" size={20} />Bericht</Link>}
            <Link href="/einstellungen" onClick={() => setOpen(null)} className="flex min-h-12 items-center gap-3 rounded-md px-3 font-semibold hover:bg-selected">
              <Icon name="settings" size={20} />Einstellungen
              {n > 0 && <span className="ml-auto flex items-center gap-1 text-[12.5px] font-normal text-muted"><Icon name="offline" size={16} />{n} nur hier</span>}
            </Link>
            {!team && authConfigured && org.isDemo && (
              <button type="button" onClick={() => { chooseDemo(false); window.location.replace("/"); }} className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left font-semibold hover:bg-selected"><Icon name="arrow-right" size={20} />Demo verlassen</button>
            )}
            {/* Anmeldung auf diesem Gerät beenden (ADR 0019). Erfasstes bleibt auf dem Gerät. */}
            <button type="button" onClick={async () => { setOpen(null); await signOut(); window.location.replace("/login/"); }} className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left font-semibold hover:bg-selected"><Icon name="logout" size={20} />Abmelden</button>
          </div>
        </Sheet>
      )}
      {open === "feedback" && <FeedbackSheet onClose={() => setOpen(null)} />}
    </>
  );
}

/** Hell, dunkel oder wie das Gerät: direkt im Profil, nicht versteckt in den Einstellungen. */
function ThemeRow() {
  const [theme, setTheme] = useTheme();
  return (
    <div className="flex min-h-12 items-center gap-3 rounded-md px-3">
      <Icon name="settings" size={20} className="opacity-0" />
      <span className="flex-1 font-semibold">Darstellung</span>
      <Segmented size="sm" label="Darstellung" value={theme} onChange={setTheme} options={[["hell", "Hell"], ["dunkel", "Dunkel"], ["system", "Gerät"]]} />
    </div>
  );
}

/** Handy: Leiste unten, Melden in der Mitte (ADR 0029): Start, Offen, Melden, Scannen, Areal. */
function Dock({ home }: { home: boolean }) {
  const at = useWhere(home);
  const waiting = useWaiting();
  const item = (on: boolean) => cx("relative flex min-h-12 flex-col items-center justify-center gap-1 text-[12px] leading-none transition-colors duration-[160ms] active:scale-95", on ? "font-semibold text-ink" : "text-muted");
  return (
    <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-[4000] border-t border-line bg-canvas px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 md:hidden print:hidden">
      <div className="mx-auto grid max-w-md grid-cols-5 items-center">
        <Link href="/" aria-current={at.home ? "page" : undefined} className={item(at.home)}><Mark size={22} />Start</Link>
        <Link href="/offen" aria-current={at.open ? "page" : undefined} aria-label={`Aufgaben${waiting ? `, ${waiting} warten auf dich` : ""}`} className={item(at.open)}>
          <Icon name="tasks" size={22} />Aufgaben
          {!!waiting && <span key={waiting} className="ar-pop tnum absolute right-3 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-on-primary" aria-hidden>{waiting}</span>}
        </Link>
        {/* Melden beschriftet wie alle anderen (ADR 0008, Audit 1.18 Nr. 11): ein «+» allein ist auch «Auftrag erfassen» */}
        <Link href="/meldungen/neu" aria-current={at.report ? "page" : undefined} className={cx(item(at.report), "-mt-3")}>
          <span className="grid h-12 w-12 place-items-center rounded-full bg-primary text-on-primary transition-transform duration-120 active:scale-90"><Icon name="plus" size={24} /></span>Melden
        </Link>
        <Link href="/scan" aria-current={at.scan ? "page" : undefined} className={item(at.scan)}><Icon name="qr" size={22} />Scannen</Link>
        <Link href="/areal" aria-current={at.areal ? "page" : undefined} className={item(at.areal)}><Icon name="areal" size={22} />Areal</Link>
      </div>
    </nav>
  );
}

/** Signet aus dem Brand Kit (logos/mark-*.svg), Pfad unverändert, Farbe über currentColor. */
export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className={className}>
      <path fill="currentColor" transform="translate(2 2)" d="M0 28 H22 V0 H96 V46 H84 A48 48 0 0 0 36 94 V96 H0 Z" />
    </svg>
  );
}

/** Bereich Areal mit dunklem Kopf (ADR 0030, Nachtrag 1.19): die Seite zieht ihre Ränder selbst. */
const arealBleed = (path: string) => ["/areal", "/anlaesse", "/inventar", "/lager", "/firmen", "/wiederkehrend", "/auswertung", "/auswertung/winterdienst", "/export"].includes(path);
