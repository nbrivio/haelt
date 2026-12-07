"use client";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { can, normalize, searchScore, statusLabel } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { locationPath } from "@/lib/format";
import { cx, Icon, type IconName } from "./ui";

interface Item { id: string; group: string; label: string; meta?: string; icon: IconName; href: string; keywords?: string; code?: string; aliases?: string[] }
const Ctx = createContext<{ open(q?: string): void }>({ open: () => {} });
export const useCommand = () => useContext(Ctx);


/**
 * Befehlsleiste statt Menü: ein Feld für alles. Springen, finden, handeln.
 * Öffnet mit ⌘K / Ctrl+K oder «/», und über das Dock.
 */
export function CommandProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const open = useCallback((initial = "") => { setQ(initial); setOpen(true); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName));
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); open(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {isOpen && <Palette q={q} setQ={setQ} onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}

function Palette({ q, setQ, onClose }: { q: string; setQ(v: string): void; onClose(): void }) {
  const { me } = useApp();
  const router = useRouter();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(0);
  const data = useData(async (r) => ({ locations: await r.locations(), orders: await r.orders(), assets: await r.assets(), plans: await r.controlPlans() }));

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [
      { id: "a-melden", group: "Handeln", label: "Meldung erfassen", icon: "plus", href: "/meldungen/neu", keywords: "schaden problem melden foto" },
      { id: "a-scan", group: "Handeln", label: "Etikett scannen", icon: "qr", href: "/scan", keywords: "qr code inventar id" },
      ...(can(me.role, "asset.create") ? [{ id: "a-objekt", group: "Handeln", label: "Objekt erfassen", icon: "inventory" as const, href: "/inventar/neu", keywords: "inventar neu gerät" }] : []),
      ...(can(me.role, "issue.triage") ? [{ id: "a-auftrag", group: "Handeln", label: "Auftrag anlegen", icon: "work-order" as const, href: "/auftraege/neu", keywords: "planen aufgabe termin" }] : []),
      ...(can(me.role, "control.plan") ? [{ id: "a-wiederkehrend", group: "Handeln", label: "Wiederkehrende Arbeit erfassen", icon: "repeat" as const, href: "/wiederkehrend/neu", keywords: "rasen mähen wartung jährlich monatlich wöchentlich plan checkliste kontrolle" }] : []),
      ...(can(me.role, "site.configure") ? [{ id: "a-areal", group: "Handeln", label: "Areal einrichten", icon: "areal" as const, href: "/areal/einrichten", keywords: "gebäude adresse egid karte" }] : []),
      { id: "n-start", group: "Springen", label: "Start", meta: "Areal, Wetter, für dich offen", icon: "areal", href: "/", keywords: "home übersicht wetter areal" },
      { id: "n-heute", group: "Springen", label: "Aufgaben", meta: "Was ansteht", icon: "tasks", href: "/offen", keywords: "heute liste offen" },
      { id: "n-anlaesse", group: "Springen", label: "Anlässe", meta: "Belegung, Vermietung", icon: "calendar", href: "/anlaesse", keywords: "events vermietung halle belegung elternabend turnier" },
      { id: "n-erledigt", group: "Springen", label: "Erledigt", meta: "Abgeschlossene Arbeit", icon: "check", href: "/offen?ansicht=erledigt", keywords: "aufträge verlauf erledigt pendenzen" },
      { id: "n-meldungen", group: "Springen", label: "Meldungen", icon: "message", href: "/meldungen", keywords: "tickets eingang" },
      { id: "n-wiederkehrend", group: "Springen", label: "Wiederkehrend", meta: "Arbeiten, Kontrollen, Jahresplan", icon: "repeat", href: "/wiederkehrend", keywords: "kontrollen prüfung rundgang checkliste spielplatz feuerlöscher fluchtweg jahresplan wartung" },
      { id: "n-inventar", group: "Springen", label: "Inventar", icon: "inventory", href: "/inventar", keywords: "objekte geräte" },
      { id: "n-liste", group: "Springen", label: "Areal", meta: "Lageplan, Gebäude und Räume", icon: "areal", href: "/areal", keywords: "räume liste standorte plan 3d karte gebäude" },
      { id: "n-firmen", group: "Springen", label: "Firmen", meta: "Fachfirmen, Anruf in einem Tipp", icon: "user", href: "/firmen", keywords: "kontakte handwerker heizung elektriker lift telefon" },
      { id: "n-lager", group: "Springen", label: "Lager", meta: "Verbrauchsmaterial, Nachbestellen", icon: "equipment", href: "/lager", keywords: "material bestand nachbestellen wc papier salz" },
      ...(can(me.role, "report.view") ? [{ id: "n-auswertung", group: "Springen", label: "Bericht", meta: "Monat, Rapport, Winterdienst, Export", icon: "report" as const, href: "/auswertung", keywords: "rapport monat statistik pdf gemeinde schulleitung" }] : []),
      ...(can(me.role, "report.view") ? [{ id: "n-export", group: "Springen", label: "Export", meta: "Excel, CSV, PDF", icon: "export" as const, href: "/export", keywords: "excel csv pdf herunterladen liste jahresplan nachweis zähler inventar" }] : []),
      ...(can(me.role, "location.qr") ? [{ id: "n-qr", group: "Springen", label: "QR für Meldungen", meta: "Lehrpersonen melden ohne Konto", icon: "qr" as const, href: "/areal/qr", keywords: "lehrer melden tür etikett aussen" }] : []),
      ...(can(me.role, "location.edit") ? [{ id: "n-verwalten", group: "Springen", label: "Areal verwalten", meta: "Adresse, Gebäude, Räume", icon: "areal" as const, href: "/areal/verwalten", keywords: "raum gebäude adresse lage ort anlegen umbenennen archivieren" }] : []),
      { id: "n-team", group: "Springen", label: "Team", icon: "users", href: "/team", keywords: "personen rolle wechseln" },
    ];
    if (!data) return out;
    const { locations, orders, assets, plans } = data;
    if (can(me.role, "control.run")) for (const p of plans.filter((x) => x.active)) out.push({ id: `k-${p.id}`, group: "Wiederkehrend", label: p.items.length ? `${p.name} abhaken` : p.name, meta: locationPath(p.locationId, locations), icon: p.items.length ? "checklist" : "sync", href: p.items.length ? `/kontrollen/durchfuehren?id=${p.id}` : `/wiederkehrend/detail?id=${p.id}`, keywords: "kontrolle prüfen rundgang wiederkehrend" });
    for (const l of locations.filter((x) => x.type !== "site" && !x.archivedAt)) {
      out.push({ id: `l-${l.id}`, group: "Orte", label: l.name, meta: `${l.code} · ${locationPath(l.id, locations)}${l.aliases?.length ? ` · auch «${l.aliases.join("», «")}»` : ""}`, icon: l.type === "zone" ? "grounds" : l.type === "building" ? "building" : "room", href: `/areal?ort=${l.id}`, code: l.code, aliases: l.aliases, keywords: locationPath(l.id, locations) });
    }
    const seeAll = can(me.role, "order.viewAll");
    for (const o of orders.filter((x) => x.status !== "completed" && x.status !== "cancelled" && (seeAll || x.ownerId === me.id))) {
      out.push({ id: `o-${o.id}`, group: "Aufträge", label: o.title, meta: `${statusLabel[o.status]} · ${locationPath(o.locationId, locations)}`, icon: "work-order", href: `/auftraege/detail?id=${o.id}` });
    }
    for (const a of assets) out.push({ id: `i-${a.id}`, group: "Objekte", label: a.name, meta: `${a.assetTag} · ${locationPath(a.locationId, locations)}`, icon: "inventory", href: `/inventar/objekt?id=${a.id}`, keywords: `${a.assetTag} ${a.serialNumber ?? ""} ${a.category}` });
    return out;
  }, [data, me]);

  const needle = normalize(q);
  // Treffer nach Punktzahl: exakte Nummer oder Rufname zuerst, Gruppen nach ihrem besten Treffer (Enter nimmt den ersten).
  const scored = needle
    ? items.map((i, n) => ({ i, n, s: searchScore(needle, { code: i.code, name: i.label, aliases: i.aliases, extra: `${i.meta ?? ""} ${i.keywords ?? ""}` }) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.n - b.n)
    : items.filter((i) => i.group === "Handeln" || i.group === "Springen").map((i, n) => ({ i, n, s: 0 }));
  const shown = scored.map((x) => x.i);
  const groups = [...new Set(shown.map((i) => i.group))].map((g) => ({ g, list: shown.filter((i) => i.group === g).slice(0, needle ? 6 : 10) }));
  const flat = groups.flatMap((g) => g.list);
  const go = (i: Item | undefined) => { if (!i) return; onClose(); router.push(i.href); };

  useEffect(() => { input.current?.focus(); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setActive(0); }, [q]);

  return (
    <div className="fixed inset-0 z-[5000] flex items-start justify-center bg-[#0A2724]/40 px-3 pt-[8vh] backdrop-blur-[2px] motion-safe:animate-[ar-fade_160ms_ease-out]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Suchen und springen" onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-lg border border-ground bg-surface shadow-[0_24px_60px_rgb(22_27_25/0.35)] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="text-muted" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nummer, Ort, Auftrag, Objekt …" enterKeyHint="go"
            role="combobox" aria-expanded aria-controls={listId} aria-activedescendant={flat[active] ? `${listId}-${flat[active]!.id}` : undefined}
            className="h-16 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted focus-visible:outline-none"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, flat.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); go(flat[active]); }
              else if (e.key === "Escape") onClose();
            }} />
          <kbd className="hidden rounded-sm border border-line px-1.5 py-0.5 font-mono text-[12px] text-muted sm:block">esc</kbd>
        </div>
        <div id={listId} role="listbox" className="max-h-[60vh] overflow-auto py-2">
          {flat.length === 0 && <p className="px-5 py-6 text-[14.5px] text-muted">Nichts gefunden für «{q.trim()}».</p>}
          {groups.map(({ g, list }) => (
            <div key={g} role="group" aria-label={g}>
              <p className="px-5 pb-1 pt-3 text-[12px] font-semibold text-muted">{g}</p>
              {list.map((i) => {
                const n = flat.indexOf(i);
                return (
                  <div key={i.id} id={`${listId}-${i.id}`} role="option" aria-selected={n === active}
                    onMouseEnter={() => setActive(n)} onClick={() => go(i)}
                    className={cx("mx-2 flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-3 py-2", n === active && "bg-selected")}>
                    <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-md", n === active ? "bg-ground text-growth" : "bg-concrete text-ground dark:bg-surface-2 dark:text-ink")}><Icon name={i.icon} size={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{i.label}</span>
                      {i.meta && <span className="block truncate text-[12.5px] text-muted">{i.meta}</span>}
                    </span>
                    {n === active && <Icon name="arrow-right" size={20} className="text-muted" />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
