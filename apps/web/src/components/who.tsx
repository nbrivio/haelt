"use client";
import { useEffect, useRef, useState } from "react";
import { roleLabel, type Member, type Organization } from "@a-real/domain";
import type { Repository } from "@a-real/data";
import { SHARE_MODES, type ShareMode } from "@/lib/device";
import { cx, Icon } from "./ui";

export const initials = (name: string) => name.split(/[\s.]+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

/**
 * «Wer arbeitet?» (ADR 0012). Erscheint beim Start ohne Person, nach einer Pause auf geteilten Geräten
 * oder über «Gerät übergeben». Grosse Kacheln, ein Tipp, keine Tastatur.
 */
export function WhoWorks({ repo, org, members, current, mode, onPick, onCancel }: {
  repo: Repository; org: Organization; members: Member[]; current: string | null; mode: ShareMode; onPick(id: string): void; onCancel?(): void;
}) {
  const [load, setLoad] = useState<Record<string, number>>({});
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let alive = true;
    repo.orders().then((os) => {
      if (!alive) return;
      const m: Record<string, number> = {};
      for (const o of os) if (o.ownerId && o.status !== "completed" && o.status !== "cancelled") m[o.ownerId] = (m[o.ownerId] ?? 0) + 1;
      setLoad(m);
    });
    return () => { alive = false; };
  }, [repo]);
  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => {
    if (!onCancel) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onCancel]);

  const active = members.filter((m) => m.active);
  // Zuletzt aktive Person zuerst: meist kommt sie nach der Pause zurück.
  const ordered = [...active].sort((a, b) => (a.id === current ? -1 : b.id === current ? 1 : 0));
  const hint = SHARE_MODES.find((m) => m.id === mode)?.hint;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="who-title"
      className="fixed inset-0 z-[6000] overflow-auto bg-canvas motion-safe:animate-[ar-fade_160ms_ease-out]">
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),20px)] md:justify-center md:py-12">
        <div className="mb-8 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/wordmark-ground.svg" alt="a—real" width={96} height={27} className="dark:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/wordmark-concrete.svg" alt="a—real" width={96} height={27} className="hidden dark:block" />
          <span className="h-6 w-px bg-line" aria-hidden />
          <span className="truncate text-[15px] font-medium">{org.name}</span>
          {org.isDemo && <span className="shrink-0 rounded-sm bg-signal px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#161B19]">Demo</span>}
          {onCancel && (
            <button type="button" onClick={onCancel} aria-label="Schliessen, weiter wie bisher" className="ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink">
              <Icon name="close" size={20} />
            </button>
          )}
        </div>
        <h1 id="who-title" className="text-[30px] font-bold leading-[1.1] tracking-[-0.03em] md:text-[36px]">Wer arbeitet?</h1>
        <p className="mt-1.5 text-[16px] text-muted">Tippe auf deinen Namen. Aufträge, Meldungen und Kontrollen laufen dann unter dir.</p>

        <ul className="mt-6 grid gap-2.5">
          {ordered.map((m, i) => {
            const n = load[m.id] ?? 0;
            const last = m.id === current;
            return (
              <li key={m.id}>
                <button ref={i === 0 ? first : undefined} type="button" onClick={() => onPick(m.id)}
                  className={cx("flex min-h-[76px] w-full items-center gap-4 rounded-lg border bg-surface px-4 py-3 text-left transition-colors duration-[120ms] hover:bg-selected active:bg-selected",
                    last ? "border-2 border-primary" : "border-line")}>
                  <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-full text-[16px] font-semibold", last ? "bg-growth text-[#161B19]" : "bg-ground text-concrete")}>{initials(m.displayName)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[19px] font-semibold leading-tight">{m.displayName}</span>
                    <span className="block truncate text-[14px] text-muted">{roleLabel[m.role]}{n > 0 ? ` · ${n} offen` : ""}{last ? " · zuletzt hier" : ""}</span>
                  </span>
                  <Icon name="arrow-right" size={22} className="shrink-0 text-muted" />
                </button>
              </li>
            );
          })}
        </ul>

        <p className="mt-6 flex gap-2 text-[14px] text-muted">
          <Icon name="users" size={20} className="shrink-0" />
          <span>Gerät: {SHARE_MODES.find((m) => m.id === mode)?.label}. {hint} Ändern unter «Team und Gerät».{org.isDemo ? " Eigene Konten mit PIN kommen mit dem Server." : ""}</span>
        </p>
      </div>
    </div>
  );
}
