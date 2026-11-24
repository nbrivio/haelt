"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ClipboardList, CloudOff, House, MapPin, Package, Plus, ScanLine, Users } from "lucide-react";
import { roleLabel } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";

const NAV = [
  { href: "/", label: "Heute", icon: House },
  { href: "/aufgaben", label: "Aufgaben", icon: ClipboardList },
  { href: "/inventar", label: "Inventar", icon: Package },
  { href: "/standorte", label: "Standorte", icon: MapPin },
  { href: "/team", label: "Team", icon: Users },
];
const active = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function Wordmark() {
  return <span className="text-[22px] font-extrabold tracking-tight">hält<span className="text-signal">.</span></span>;
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { org, me } = useApp();
  const pending = useData(async (r) => (await r.outbox()).filter((o) => o.status === "pending").length);
  return (
    <div className="flex min-h-dvh">
      <nav aria-label="Hauptnavigation" className="hidden w-60 shrink-0 flex-col gap-6 bg-graphite p-4 text-[#faf9f5] lg:flex print:hidden">
        <Link href="/" className="px-2 pt-1" aria-label="hält. Startseite"><Wordmark /></Link>
        <ul className="flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} aria-current={active(path, href) ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium ${active(path, href) ? "bg-[#faf9f5] text-graphite" : "hover:bg-white/10"}`}>
                <Icon size={18} aria-hidden />{label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-col gap-2">
          <Link href="/scan" className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/25 text-[15px] font-semibold hover:bg-white/10"><ScanLine size={18} aria-hidden />Scannen</Link>
          <Link href="/erfassen" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-on"><Plus size={18} aria-hidden />Meldung erfassen</Link>
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-2 text-[13px] print:hidden">
          <span className="flex items-center gap-2">
            <span className="lg:hidden"><Wordmark /></span>
            <span className="font-semibold">{org.name}</span>
            {org.isDemo && <span className="rounded border border-warning px-1.5 font-bold text-warning">DEMO · fiktive Daten</span>}
          </span>
          <span className="flex items-center gap-4 text-muted">
            <span className="flex items-center gap-1.5" title="Es ist noch kein Server verbunden. Änderungen bleiben auf diesem Gerät.">
              <CloudOff size={14} aria-hidden />{pending ?? 0} Änderungen nur lokal
            </span>
            <Link href="/team" className="font-semibold text-ink underline-offset-2 hover:underline">{me.displayName} · {roleLabel[me.role]}</Link>
          </span>
        </div>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 lg:px-8 lg:pb-10">{children}</main>
      </div>

      <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        <ul className="grid grid-cols-5">
          {[NAV[0]!, NAV[1]!, { href: "/erfassen", label: "Erfassen", icon: Plus }, NAV[2]!, NAV[3]!].map(({ href, label, icon: Icon }) => {
            const on = active(path, href);
            const capture = href === "/erfassen";
            return (
              <li key={href}>
                <Link href={href} aria-current={on ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${on ? "text-ink" : "text-muted"}`}>
                  <span className={capture ? "flex h-8 w-11 items-center justify-center rounded-lg bg-accent text-accent-on" : on ? "flex h-8 w-11 items-center justify-center rounded-lg bg-surface-2" : "flex h-8 w-11 items-center justify-center"}><Icon size={20} aria-hidden /></span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
