"use client";
import { useState } from "react";
import { cleanAliases, type Location } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { Sheet } from "./sheet";
import { Button, Icon, inputCls } from "./ui";

/** Rufnamen pflegen: wie das Team den Ort nennt. Erscheinen in Suche, Ort wählen und Befehlsleiste. */
export function AliasSheet({ location: l, onClose }: { location: Location; onClose(): void }) {
  const { repo, me, refresh } = useApp();
  const [list, setList] = useState<string[]>(l.aliases ?? []);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const add = () => {
    const next = cleanAliases([...list, draft], l);
    if (!next.ok) { setError(next.message); return; }
    if (next.value.length === list.length && draft.trim()) { setError(`«${draft.trim()}» ist schon Name, Nummer oder Rufname.`); return; }
    setError(null); setList(next.value); setDraft("");
  };
  const save = async () => {
    setBusy(true); setError(null);
    const pending = draft.trim() ? [...list, draft] : list;
    const res = await repo.setLocationAliases(l.id, l.version, pending, me);
    setBusy(false);
    if (res.ok) { refresh(); onClose(); } else setError(res.message ?? "Das hat nicht geklappt.");
  };
  return (
    <Sheet title={`Rufnamen · ${l.name}`} onClose={onClose}
      footer={<Button variant="primary" className="w-full" disabled={busy} onClick={() => void save()}>Speichern</Button>}>
      <div className="px-2 pt-1">
        <p className="mb-3 text-[15px]">Wie nennt ihr diesen Ort im Alltag? Rufnamen findet man beim Suchen, beim Melden und in «Ort wählen».</p>
        <p className="mb-3 text-[14px] text-muted"><span className="font-mono">{l.code}</span> · {l.name}</p>
        {list.length > 0 && (
          <ul className="mb-4 flex flex-wrap gap-1.5" aria-label="Rufnamen">
            {list.map((a) => (
              <li key={a} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-control bg-surface pl-3.5 pr-1 text-[15px] font-semibold">
                {a}
                <button type="button" aria-label={`«${a}» entfernen`} onClick={() => setList(list.filter((x) => x !== a))} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={16} /></button>
              </li>
            ))}
          </ul>
        )}
        <label htmlFor="alias-new" className="mb-1.5 block text-[14px] font-medium">Rufname hinzufügen</label>
        <div className="flex gap-2">
          <input id="alias-new" data-autofocus className={inputCls} value={draft} maxLength={32} enterKeyHint="done" placeholder="z. B. LZ, Altbau, Halle 2"
            onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <Button onClick={add} disabled={!draft.trim()} aria-label="Hinzufügen"><Icon name="plus" size={20} /></Button>
        </div>
        {error && <p role="alert" className="mt-2 text-[14px] font-medium text-danger">{error}</p>}
      </div>
    </Sheet>
  );
}
