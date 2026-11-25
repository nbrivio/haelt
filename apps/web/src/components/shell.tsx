"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { roleLabel } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { CommandProvider, useCommand } from "./command";
import { cx, Icon } from "./ui";

export const initials = (name: string) => name.split(/[\s.]+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

/**
 * Kein klassisches Menü. Das Areal ist der Ausgangspunkt, alles andere sind Ebenen darüber.
 * Das Dock bleibt überall gleich: zurück zum Areal, suchen und springen, melden, scannen.
 */
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const home = path === "/";
  return (
    <CommandProvider>
      {home ? children : <Layer>{children}</Layer>}
      <Dock home={home} />
    </CommandProvider>
  );
}

/** Kopf und Rahmen für alle Ebenen über dem Areal. */
function Layer({ children }: { children: ReactNode }) {
  const { org } = useApp();
  const { open } = useCommand();
  // Hyperlocal: a—real | Name des Areals (eingerichtetes Areal vor der Demo-Anlage)
  const site = useData(async (r) => {
    const sites = (await r.locations()).filter((l) => l.type === "site" && !l.archivedAt);
    return (sites.find((s) => s.geoSource === "gwr") ?? sites[0])?.name;
  });
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 md:h-16 md:px-8">
          <Lockup org={site ?? org.name} demo={org.isDemo} compact />
          <button type="button" onClick={() => open()}
            className="ml-auto hidden h-11 w-72 items-center gap-2 rounded-md border border-control bg-surface px-3 text-left text-[15px] text-muted hover:bg-selected md:flex">
            <Icon name="search" size={20} /><span className="flex-1">Suchen oder springen</span>
            <kbd className="rounded-sm border border-line px-1.5 font-mono text-[12px]">⌘K</kbd>
          </button>
          <Profile className="ml-auto md:ml-0" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 pb-36 pt-3 md:px-8 md:pt-6">{children}</main>
    </div>
  );
}

/** a—real | Areal: Masterlogo unverändert, Ortsname in Standardschrift, getrennt durch eine Linie. */
export function Lockup({ org, demo, invert, compact }: { org: string; demo: boolean; invert?: boolean; compact?: boolean }) {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-3" aria-label={`a—real, ${org}. Zum Areal`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={invert ? "/brand/logos/wordmark-concrete.svg" : "/brand/logos/wordmark-ground.svg"} alt="" width={96} height={27} className="shrink-0" />
      <span className={cx("h-6 w-px shrink-0", compact && "hidden sm:block", invert ? "bg-concrete/40" : "bg-ground/30")} aria-hidden />
      <span className={cx("truncate text-[15px] font-medium", compact && "hidden sm:block", invert ? "text-concrete" : "text-ink")}>{org}</span>
      {demo && <span className="shrink-0 rounded-sm bg-signal px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ground">Demo</span>}
    </Link>
  );
}

export function Profile({ className }: { className?: string }) {
  const { me } = useApp();
  const pending = useData(async (r) => (await r.outbox()).filter((o) => o.status === "pending").length);
  const n = pending ?? 0;
  return (
    <Link href="/team" className={cx("flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-1 transition-colors hover:bg-selected", n > 0 && "sm:pr-3", className)}
      aria-label={`${me.displayName}, ${roleLabel[me.role]}.${n ? ` ${n} ${n === 1 ? "Änderung liegt" : "Änderungen liegen"} nur auf diesem Gerät.` : ""} Team öffnen`}
      title={n ? `${n} ${n === 1 ? "Änderung liegt" : "Änderungen liegen"} nur auf diesem Gerät, bis ein Server verbunden ist` : me.displayName}>
      <span className="grid h-9 w-9 place-items-center rounded-full bg-ground text-[13px] font-semibold text-concrete">{initials(me.displayName)}</span>
      {n > 0 && <span className="hidden items-center gap-1 text-[13px] font-medium text-ink sm:flex"><Icon name="offline" size={16} /><span className="tnum">{n} lokal</span></span>}
    </Link>
  );
}

function Dock({ home }: { home: boolean }) {
  const { open } = useCommand();
  const { me } = useApp();
  const path = usePathname();
  // Badge: was auf eine Handlung von mir wartet. Leitung: neue Meldungen und Prüfungen; sonst: mir zugewiesen, nicht begonnen.
  const waiting = useData(async (r) => {
    const [issues, orders] = await Promise.all([r.issues(), r.orders()]);
    return me.role === "lead"
      ? issues.filter((i) => i.status === "new").length + orders.filter((o) => o.status === "review").length
      : orders.filter((o) => o.ownerId === me.id && o.status === "assigned").length;
  }, [me.id, me.role]);
  const work = path.startsWith("/auftraege") || path === "/meldungen";
  const scan = path.startsWith("/scan");
  const item = "relative flex h-14 min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-full px-2.5 text-[11px] font-medium leading-none transition-colors duration-[120ms] sm:min-w-16 sm:px-3";
  const on = "bg-growth text-ground";
  const off = "hover:bg-white/10";
  return (
    <nav aria-label="Hauptnavigation" className="pointer-events-none fixed inset-x-0 bottom-0 z-[4000] flex justify-center px-2 pb-[max(env(safe-area-inset-bottom),12px)] print:hidden">
      <div className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-ground p-1.5 text-concrete shadow-[0_12px_32px_rgb(22_27_25/0.35)]">
        <Link href="/" aria-current={home ? "page" : undefined} className={cx(item, home ? on : off)}>
          <Mark size={22} /><span>Areal</span>
        </Link>
        <Link href="/auftraege" aria-current={work ? "page" : undefined} aria-label={`Aufträge${waiting ? `, ${waiting} warten auf dich` : ""}`} className={cx(item, work ? on : off)}>
          <Icon name="work-order" size={22} /><span>Aufträge</span>
          {!!waiting && <span className={cx("tnum absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-semibold", work ? "bg-ground text-growth" : "bg-growth text-ground")} aria-hidden>{waiting}</span>}
        </Link>
        <Link href="/scan" aria-current={scan ? "page" : undefined} className={cx(item, scan ? on : off)}>
          <Icon name="qr" size={22} /><span>Scannen</span>
        </Link>
        <button type="button" onClick={() => open()} aria-label="Suchen und springen" className={cx(item, off)}>
          <Icon name="search" size={22} /><span>Suchen</span>
        </button>
        <Link href="/meldungen/neu" aria-current={path === "/meldungen/neu" ? "page" : undefined} className="ml-1 flex h-14 items-center gap-1.5 rounded-full bg-concrete pl-3.5 pr-4 text-[15px] font-semibold text-ground transition-colors duration-[120ms] hover:bg-white aria-[current=page]:bg-growth sm:gap-2 sm:px-5">
          <Icon name="plus" size={22} />Melden
        </Link>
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
