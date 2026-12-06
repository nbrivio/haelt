"use client";
import { useState } from "react";
import { ArealInhalt, ArealKopf } from "@/components/areal-kopf";
import { can, fmtNumber, stockState, stockStateLabel, type Location, type StockItem, type StockItemDraft } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { fmtWhen, locationCode, locationPath } from "@/lib/format";
import { LocationPicker } from "@/components/location-select";
import { Sheet } from "@/components/sheet";
import { Button, cx, Empty, Field, Icon, inputCls, listCls, Loading, Notice, Section } from "@/components/ui";
import { Action } from "@/components/action";
import { Roll, useFlip } from "@/components/motion";

/**
 * Verbrauchsmaterial (ADR 0023): Bestand, Mindestbestand, Lagerort. Entnehmen und Ergänzen mit zwei Tipps;
 * unter Mindestbestand steht «Nachbestellen» in «Offen». Geräte mit «Ersatz nötig» stehen im Inventar.
 */
export default function LagerPage() {
  const { me } = useApp();
  const data = useData(async (r) => ({ items: await r.stockItems(), locations: await r.locations(), moves: await r.stockMovements() }));
  const [open, setOpen] = useState<StockItem | "neu" | null>(null);
  const flip = useFlip<HTMLDivElement>();
  if (!data) return <div className="p-4 md:p-8"><Loading /></div>;
  const mayEdit = can(me.role, "stock.edit");
  const low = data.items.filter((i) => stockState(i) !== "ok");
  const rest = data.items.filter((i) => stockState(i) === "ok");
  const row = (i: StockItem) => {
    const st = stockState(i);
    const last = data.moves.find((m) => m.itemId === i.id);
    return (
      <li key={i.id} data-flip={i.id} className="bg-canvas">
        <button type="button" onClick={() => setOpen(i)} className="flex min-h-16 w-full items-center gap-4 px-3 py-3 text-left transition-colors duration-[120ms] hover:bg-selected">
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold leading-snug">{i.name}</span>
            <span className="mt-0.5 block text-[13.5px] text-muted"><span className="font-mono">{locationCode(i.locationId, data.locations)}</span> · mind. {fmtNumber(i.minQuantity)} {i.unit}{last ? ` · ${fmtWhen(last.createdAt)}` : ""}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className={cx("tnum block font-display text-[29px] font-light leading-none transition-colors duration-[260ms]", st !== "ok" && "text-danger")}><Roll value={fmtNumber(i.quantity)} rank={i.quantity} /></span>
            <span className={cx("mt-1 block text-[12.5px]", st === "ok" ? "text-muted" : "font-semibold text-danger")}>{i.unit}{st !== "ok" && st !== "low" ? ` · ${stockStateLabel[st]}` : ""}</span>
          </span>
        </button>
      </li>
    );
  };
  return (
    <>
      <ArealKopf current="lager" title="Lager" eyebrow="Verbrauchsmaterial"
        meta={data.items.length > 0 && (low.length > 0 ? <span className="text-stage-text"><Roll value={low.length} /> nachbestellen</span> : "alles vorrätig")}
        actions={mayEdit && <Action icon="plus" tone="lime" label="Material erfassen" onClick={() => setOpen("neu")} />} />
      <ArealInhalt>
      {data.items.length === 0 ? (
        <Empty title="Noch kein Material" shape="07-zone" action={mayEdit && <Button variant="primary" onClick={() => setOpen("neu")}>Erstes Material erfassen</Button>}>
          WC-Papier, Leuchtmittel, Streusalz, Abfallsäcke: Bestand und Mindestbestand. Unter dem Minimum erscheint «Nachbestellen» bei den Aufgaben.
        </Empty>
      ) : (
        <div ref={flip} className="relative">
          {low.length > 0 && <Section title="Nachbestellen" aside={<Roll value={low.length} />}><ul className={listCls}>{low.map(row)}</ul></Section>}
          {rest.length > 0 && <Section title={low.length ? "Genügend" : "Material"} aside={<Roll value={rest.length} />}><ul className={listCls}>{rest.map(row)}</ul></Section>}
        </div>
      )}
      {open === "neu" && <ItemSheet locations={data.locations} onClose={() => setOpen(null)} />}
      {open && open !== "neu" && <MoveSheet key={open.id} item={data.items.find((i) => i.id === open.id) ?? open} locations={data.locations} onClose={() => setOpen(null)} />}
      </ArealInhalt>
    </>
  );
}

/** Entnehmen oder ergänzen: Menge mit Tipps, dann ein Knopf. Zählen und Bearbeiten darunter. */
function MoveSheet({ item, locations, onClose }: { item: StockItem; locations: Location[]; onClose(): void }) {
  const { repo, me, refresh } = useApp();
  const [amount, setAmount] = useState(1);
  const [count, setCount] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mayEdit = can(me.role, "stock.edit");
  const act = async (fn: () => ReturnType<typeof repo.moveStock>) => {
    setBusy(true); setError(null);
    const res = await fn();
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    refresh(); onClose();
  };
  if (edit) return <ItemSheet item={item} locations={locations} onClose={onClose} />;
  const n = count === null ? null : Number(count.replace(",", "."));
  return (
    <Sheet title={item.name} onClose={onClose}>
      <div className="px-2 pt-1">
        {error && <Notice tone="danger">{error}</Notice>}
        <p className="text-[13.5px] text-muted">{locationPath(item.locationId, locations)} · mind. {fmtNumber(item.minQuantity)} {item.unit}</p>
        <p className="tnum mt-2 font-display text-[42px] font-light leading-none">{fmtNumber(item.quantity)} <span className="font-sans text-[16px] text-muted">{item.unit}</span></p>
        <div className="mt-5 flex items-center gap-2" aria-label="Menge">
          <button type="button" onClick={() => setAmount(Math.max(1, amount - 1))} className="grid h-12 w-12 place-items-center rounded-full border border-control text-[20px] transition-[background-color,transform] duration-[120ms] hover:bg-selected active:scale-90" aria-label="Weniger">−</button>
          <span className="tnum min-w-16 text-center font-display text-[29px]"><Roll value={amount} /></span>
          <button type="button" onClick={() => setAmount(amount + 1)} className="grid h-12 w-12 place-items-center rounded-full border border-control text-[20px] transition-[background-color,transform] duration-[120ms] hover:bg-selected active:scale-90" aria-label="Mehr">+</button>
          {[5, 10].map((q) => <button key={q} type="button" onClick={() => setAmount(q)} aria-pressed={amount === q} className={cx("ml-1 min-h-11 rounded-full border px-3 text-[13.5px] font-semibold transition-[background-color,border-color,color,transform] duration-[160ms] active:scale-95", amount === q ? "border-primary bg-primary text-on-primary" : "border-control hover:bg-selected")}>{q}</button>)}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="primary" disabled={busy} onClick={() => void act(() => repo.moveStock(item.id, "take", amount, null, me))} className="min-h-14 text-[16px] active:scale-[0.98] [transition-property:background-color,transform]"><Roll value={amount} className="tnum" /> entnommen</Button>
          <Button disabled={busy} onClick={() => void act(() => repo.moveStock(item.id, "add", amount, null, me))} className="min-h-14 text-[16px] active:scale-[0.98] [transition-property:background-color,transform]"><Roll value={amount} className="tnum" /> ergänzt</Button>
        </div>
        {mayEdit && (
          <div className="mt-6 border-t border-line pt-4">
            {count === null ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="quiet" onClick={() => setCount(String(item.quantity))}><Icon name="checklist" size={20} />Gezählt</Button>
                <Button variant="quiet" onClick={() => setEdit(true)}><Icon name="edit" size={20} />Bearbeiten</Button>
              </div>
            ) : (
              <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (n !== null && Number.isFinite(n) && n >= 0) void act(() => repo.countStock(item.id, item.version, n, me)); }}>
                <Field label={`Gezählter Bestand (${item.unit})`}><input className={inputCls} inputMode="decimal" value={count} onChange={(e) => setCount(e.target.value)} autoFocus /></Field>
                <Button type="submit" variant="primary" disabled={busy || n === null || !Number.isFinite(n) || n < 0} className="mb-5">Speichern</Button>
              </form>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function ItemSheet({ item, locations, onClose }: { item?: StockItem; locations: Location[]; onClose(): void }) {
  const { repo, me, refresh } = useApp();
  const [d, setD] = useState({ name: item?.name ?? "", unit: item?.unit ?? "Stk.", quantity: String(item?.quantity ?? ""), minQuantity: String(item?.minQuantity ?? ""), locationId: item?.locationId ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const num = (s: string) => Number(s.replace(",", ".") || "0");
  const save = async (archived = false) => {
    setBusy(true); setError(null);
    const draft: StockItemDraft = { name: d.name.trim(), unit: d.unit.trim(), quantity: num(d.quantity), minQuantity: num(d.minQuantity), locationId: d.locationId };
    const res = item ? await repo.editStockItem(item.id, item.version, { name: draft.name, unit: draft.unit, minQuantity: draft.minQuantity, locationId: draft.locationId }, archived, me) : await repo.createStockItem(draft, me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    refresh(); onClose();
  };
  return (
    <Sheet title={item ? "Material bearbeiten" : "Material erfassen"} onClose={onClose}
      footer={<div className="flex gap-2"><Button variant="primary" className="flex-1" disabled={busy || d.name.trim().length < 2 || !d.locationId} onClick={() => void save()}>{busy ? "Speichert …" : "Speichern"}</Button>
        {item && <Button variant="quiet" className="!text-danger" onClick={() => { if (window.confirm(`${item.name} aus dem Lager nehmen?`)) void save(true); }}>Entfernen</Button>}</div>}>
      <div className="px-2 pt-2">
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Was"><input className={inputCls} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="z. B. WC-Papier" data-autofocus /></Field>
        <div className="mb-5 flex flex-wrap gap-1.5">
          {["Stk.", "Rollen", "kg", "l", "Pack."].map((u) => <button key={u} type="button" aria-pressed={d.unit === u} onClick={() => setD({ ...d, unit: u })} className={cx("min-h-11 rounded-full border px-3.5 text-[13.5px] font-semibold", d.unit === u ? "border-primary bg-primary text-on-primary" : "border-control")}>{u}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {!item && <Field label="Bestand jetzt"><input className={inputCls} inputMode="decimal" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} placeholder="0" /></Field>}
          <Field label="Mindestbestand" hint="darunter: nachbestellen"><input className={inputCls} inputMode="decimal" value={d.minQuantity} onChange={(e) => setD({ ...d, minQuantity: e.target.value })} placeholder="0" /></Field>
        </div>
        <LocationPicker locations={locations} value={d.locationId} onChange={(id) => setD({ ...d, locationId: id })} label="Lagerort" />
      </div>
    </Sheet>
  );
}
