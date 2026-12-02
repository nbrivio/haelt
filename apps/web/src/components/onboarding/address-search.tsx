"use client";
import { useEffect, useId, useRef, useState } from "react";
import { GeoServiceError, type AddressHit } from "@a-real/data";
import { geo } from "@/lib/geo";
import { Icon, inputCls } from "@/components/ui";

/**
 * Adresssuche als zugängliches Kombinationsfeld (ARIA 1.2 combobox).
 * Vorschläge aus dem amtlichen Gebäudeadressverzeichnis über den Suchdienst des Bundes.
 */
export function AddressSearch({ value, onSelect }: { value: AddressHit | null; onSelect(hit: AddressHit | null): void }) {
  const [text, setText] = useState(value?.label ?? "");
  const [hits, setHits] = useState<AddressHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const chosen = value?.label === text;

  useEffect(() => {
    const q = text.trim();
    if (chosen || q.length < 3) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await geo().searchAddress(q, ctrl.signal);
        setHits(r); setError(null); setActive(r.length ? 0 : -1); setOpen(true);
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
        setHits([]); setOpen(false);
        setError(e instanceof GeoServiceError ? e.message : "Die Adresssuche ist gerade nicht erreichbar.");
      } finally {
        if (!ctrl.signal.aborted) setBusy(false);
      }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [text, chosen]);

  const pick = (h: AddressHit) => { setText(h.label); setOpen(false); setHits([]); onSelect(h); };
  const showList = open && !chosen && text.trim().length >= 3;

  return (
    <div className="relative">
      <label htmlFor={`${listId}-in`} className="mb-1.5 block text-[13.5px] font-medium">Adresse des Areals</label>
      <div className="relative">
        <Icon name="search" size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          id={`${listId}-in`} ref={inputRef} className={`${inputCls} pl-10 pr-11`} value={text} autoComplete="off" spellCheck={false}
          placeholder="Strasse, Nummer, Ort" role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined} aria-describedby={`${listId}-hint`}
          onChange={(e) => { setText(e.target.value); if (value) onSelect(null); }}
          onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, hits.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
            else if (e.key === "Enter" && showList && hits[active]) { e.preventDefault(); pick(hits[active]!); }
            else if (e.key === "Escape") setOpen(false);
          }}
        />
        <span className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center">
          {busy ? <span className="m-3 text-muted" aria-label="Sucht"><Icon name="sync" size={20} className="animate-spin [animation-duration:1.4s]" /></span>
            : text && (
              <button type="button" aria-label="Adresse löschen" className="grid h-10 w-10 place-items-center rounded-md text-muted hover:bg-selected"
                onClick={() => { setText(""); setHits([]); onSelect(null); inputRef.current?.focus(); }}>
                <Icon name="close" size={20} />
              </button>
            )}
        </span>
      </div>
      <p id={`${listId}-hint`} className="mt-1.5 text-[12.5px] text-muted">
        {error ? <span role="alert" className="font-semibold text-danger">{error}</span> : "Vorschläge aus dem amtlichen Gebäudeadressverzeichnis."}
      </p>
      {showList && (
        <ul id={listId} role="listbox" aria-label="Adressvorschläge"
          className="absolute inset-x-0 top-[82px] z-30 max-h-80 overflow-auto rounded-md border border-control bg-surface py-1 shadow-[0_8px_24px_rgb(22_27_25/0.12)]">
          {hits.length === 0 && !busy && <li className="px-4 py-3 text-[13.5px] text-muted">Keine Adresse gefunden. Mit Ort oder PLZ ergänzen.</li>}
          {hits.map((h, i) => (
            <li key={h.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(h); }} onMouseEnter={() => setActive(i)}
              className={`flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2 ${i === active ? "bg-selected" : ""}`}>
              <Icon name="pin" size={20} className="text-muted" />
              <span className="min-w-0">
                <span className="block truncate text-[14.5px] font-semibold">{h.street}</span>
                <span className="block truncate text-[12.5px] text-muted">{h.place}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
