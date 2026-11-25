"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { normalize, rankBy, type Location } from "@a-real/domain";
import { locationPath } from "@/lib/format";
import { cx, Icon, type IconName } from "./ui";

const RECENT_KEY = "a-real.orte.zuletzt";
const readRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[]; } catch { return []; } };
const remember = (id: string) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 5))); } catch { /* privat */ } };
const iconOf = (l: Location): IconName => (l.type === "building" ? "building" : l.type === "zone" ? "grounds" : "room");

/**
 * Ort wählen wie man ihn nennt: Nummer, Name oder Rufname tippen («104», «halle», «Altbau»).
 * Exakte Nummer und Rufname stehen zuoberst; Enter nimmt den ersten Treffer.
 * Zuletzt genutzte Orte zuerst, sonst nach Gebäude gruppiert. Gebäude selbst sind wählbar.
 */
export function LocationPicker({ locations, value, onChange, label = "Ort", error }: {
  locations: Location[]; value: string; onChange(id: string): void; label?: string; error?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = locations.find((l) => l.id === value);
  const pick = (lid: string) => { remember(lid); onChange(lid); setOpen(false); };
  return (
    <div className="mb-5">
      <p id={`${id}-l`} className="mb-1.5 text-[14px] font-medium">{label}</p>
      <button type="button" onClick={() => setOpen(true)} aria-labelledby={`${id}-l ${id}-v`} aria-haspopup="dialog" aria-describedby={error ? `${id}-e` : undefined}
        className={cx("flex min-h-14 w-full items-center gap-3 rounded-md border bg-surface px-3 text-left transition-colors duration-[120ms] hover:bg-selected", error ? "border-danger" : "border-control")}>
        {current ? (
          <>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-ground text-growth"><Icon name={iconOf(current)} size={20} /></span>
            <span id={`${id}-v`} className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{current.name}</span>
              <span className="block truncate text-[13px] text-muted"><span className="font-mono">{current.code}</span> · {locationPath(current.id, locations)}</span>
            </span>
            <span className="text-[14px] font-semibold underline decoration-line underline-offset-4">Ändern</span>
          </>
        ) : (
          <>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-concrete text-ground dark:bg-surface-2 dark:text-ink"><Icon name="pin" size={20} /></span>
            <span id={`${id}-v`} className="flex-1 text-muted">Wo ist es? Nummer, Raum oder Rufname</span>
            <Icon name="chevron-right" size={20} className="text-muted" />
          </>
        )}
      </button>
      {error && <p id={`${id}-e`} role="alert" className="mt-1.5 text-[14px] font-medium text-danger">{error}</p>}
      {open && <Sheet locations={locations} value={value} onPick={pick} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Sheet({ locations, value, onPick, onClose }: { locations: Location[]; value: string; onPick(id: string): void; onClose(): void }) {
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [recent] = useState(readRecent);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const live = useMemo(() => locations.filter((l) => l.type !== "site" && !l.archivedAt), [locations]);
  const tops = useMemo(() => live.filter((l) => l.type === "building" || l.type === "zone").sort((a, b) => a.code.localeCompare(b.code, "de-CH", { numeric: true })), [live]);
  const under = (top: Location) => {
    const out: Location[] = [];
    const walk = (pid: string) => live.filter((l) => l.parentId === pid).sort((a, b) => a.code.localeCompare(b.code, "de-CH", { numeric: true })).forEach((l) => { out.push(l); walk(l.id); });
    walk(top.id);
    return out;
  };
  const needle = normalize(q);
  const hits = needle ? rankBy(needle, live, (l) => ({ code: l.code, name: l.name, aliases: l.aliases, extra: locationPath(l.id, locations) })) : [];
  const recents = recent.map((rid) => live.find((l) => l.id === rid)).filter((l): l is Location => !!l);

  const row = (l: Location, indent?: boolean) => (
    <li key={l.id}>
      <button type="button" onClick={() => onPick(l.id)} aria-current={l.id === value || undefined}
        className={cx("flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-1.5 text-left hover:bg-selected", indent && "pl-6", l.id === value && "bg-selected")}>
        <Icon name={iconOf(l)} size={20} className="text-muted" />
        <span className="min-w-0 flex-1">
          <span className={cx("block truncate", l.type === "building" || l.type === "zone" ? "font-semibold" : "font-medium")}>{l.name}</span>
          {!indent && <span className="block truncate text-[13px] text-muted">{locationPath(l.id, locations)}{l.aliases?.length ? ` · auch «${l.aliases.join("», «")}»` : ""}</span>}
          {indent && !!l.aliases?.length && <span className="block truncate text-[13px] text-muted">auch «{l.aliases.join("», «")}»</span>}
        </span>
        <span className="font-mono text-[12px] text-muted">{l.code}</span>
        {l.id === value && <Icon name="check" size={20} />}
      </button>
    </li>
  );

  return createPortal(
    <div className="fixed inset-0 z-[5000] flex items-end justify-center bg-[#161B19]/40 backdrop-blur-[2px] motion-safe:animate-[ar-fade_160ms_ease-out] sm:items-start sm:pt-[8vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Ort wählen" onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[20px] border border-ground bg-surface shadow-[0_24px_60px_rgb(22_27_25/0.35)] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)] sm:rounded-lg">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="text-muted" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nummer, Raum oder Rufname" enterKeyHint="go"
            onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { e.preventDefault(); onPick(hits[0].id); } }}
            aria-label="Ort suchen" className="h-16 min-w-0 flex-1 bg-transparent text-[18px] outline-none placeholder:text-muted focus-visible:outline-none" />
          <button type="button" onClick={onClose} aria-label="Schliessen" className="grid h-11 w-11 place-items-center rounded-md text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={20} /></button>
        </div>
        <div className="overflow-auto overscroll-contain p-2 pb-[max(env(safe-area-inset-bottom),8px)]">
          {needle ? (
            hits.length ? <ul>{hits.slice(0, 40).map((l) => row(l))}</ul>
              : <p className="px-3 py-6 text-[15px] text-muted">Kein Ort passt zu «{q.trim()}». Versuch es mit der Nummer, z. B. «104». Fehlt ein Rufname, kann ihn die Hauswartung unter «Gebäude und Räume» ergänzen.</p>
          ) : (
            <>
              {recents.length > 0 && (
                <section className="mb-2">
                  <h3 className="px-3 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Zuletzt</h3>
                  <ul>{recents.map((l) => row(l))}</ul>
                </section>
              )}
              {tops.map((t) => (
                <section key={t.id} className="mb-2">
                  <h3 className="px-3 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">{t.name}</h3>
                  <ul>{row(t)}{under(t).map((l) => row(l, true))}</ul>
                </section>
              ))}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
