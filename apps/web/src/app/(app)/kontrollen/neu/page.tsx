"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { can, controlKindLabel, controlTemplates, intervalLabel, type ControlItem, type ControlKind } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { LocationPicker } from "@/components/location-select";
import { kindIcon } from "@/components/controls";
import { BackLink, Button, cx, Empty, Field, Icon, inputCls, Loading, Notice, PageHeader } from "@/components/ui";

const INTERVALS = [1, 7, 14, 30, 91, 365];
const START = [["heute", "Heute"], ["morgen", "Morgen"], ["montag", "Nächster Montag"]] as const;
const startAt = (k: (typeof START)[number][0]) => {
  const d = new Date();
  if (k === "morgen") d.setDate(d.getDate() + 1);
  if (k === "montag") d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7));
  d.setHours(7, 0, 0, 0);
  return d.toISOString();
};
const chip = (on: boolean) => cx("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[13.5px] font-semibold transition-colors duration-[120ms]", on ? "border-primary bg-primary text-on-primary" : "border-control bg-surface hover:bg-selected");
let seq = 0;
const newId = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Kontrolle anlegen: Vorlage wählen, an das Areal anpassen, Ort und Rhythmus festlegen. */
export default function NewControlPage() {
  const { repo, me, refresh } = useApp();
  const router = useRouter();
  const locations = useData((r) => r.locations());
  const [tpl, setTpl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ControlKind>("safety");
  const [locationId, setLocationId] = useState("");
  const [interval, setEvery] = useState(7);
  const [start, setStart] = useState<(typeof START)[number][0]>("heute");
  const [items, setItems] = useState<ControlItem[]>([]);
  const [extra, setExtra] = useState("");
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!can(me.role, "control.plan")) return <Empty title="Kontrollen legt die Leitung an" action={<BackLink href="/kontrollen">Zu den Kontrollen</BackLink>}>Du kannst bestehende Kontrollen durchführen.</Empty>;
  if (!locations) return <Loading />;

  const pick = (key: string) => {
    const t = controlTemplates.find((x) => x.key === key)!;
    setTpl(key); setName(t.name); setKind(t.kind); setEvery(t.intervalDays);
    setItems(t.items.map((it) => ({ ...it, id: newId() })));
  };
  const addItem = () => { if (extra.trim().length < 3) return; setItems((x) => [...x, { id: newId(), text: extra.trim() }]); setExtra(""); };
  const save = async () => {
    setTried(true); setError(null);
    if (!locationId || items.length === 0 || name.trim().length < 3) return;
    const res = await repo.createControlPlan({ name, kind, locationId, intervalDays: interval, items, firstDueAt: startAt(start) }, me);
    if (!res.ok) { setError(res.message ?? "Nicht angelegt."); return; }
    refresh(); router.push("/kontrollen");
  };

  return (
    <form className="max-w-2xl" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <BackLink href="/kontrollen">Kontrollen</BackLink>
      <PageHeader title="Kontrolle anlegen" />
      {error && <Notice tone="danger">{error}</Notice>}

      <fieldset className="mb-6">
        <legend className="mb-2 text-[13.5px] font-medium">Mit einer Vorlage beginnen</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {controlTemplates.map((t) => (
            <button key={t.key} type="button" aria-pressed={tpl === t.key} onClick={() => pick(t.key)}
              className={cx("flex min-h-16 items-center gap-3 rounded-lg border-2 px-4 py-3 text-left transition-colors duration-[120ms]", tpl === t.key ? "border-ground bg-selected" : "border-transparent bg-surface hover:border-line")}>
              <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", tpl === t.key ? "bg-ground text-growth" : "bg-surface-2")}><Icon name={kindIcon[t.kind]} size={20} /></span>
              <span className="min-w-0"><span className="block font-semibold">{t.name}</span><span className="block text-[12.5px] text-muted">{intervalLabel(t.intervalDays)} · {t.items.length} Punkte</span></span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-muted">Vorlage an Anlage, Herstellerangaben und Vorgaben der Gemeinde anpassen.</p>
      </fieldset>

      {(tpl || items.length > 0) && (
        <div className="motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">
          <Field label="Name" error={tried && name.trim().length < 3 ? "Gib der Kontrolle einen Namen." : null}>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <LocationPicker locations={locations} value={locationId} onChange={setLocationId} label="Wo wird kontrolliert?"
            error={tried && !locationId ? "Ort wählen, z. B. Pausenplatz." : null} />
          <fieldset className="mb-5">
            <legend className="mb-1.5 text-[13.5px] font-medium">Wie oft?</legend>
            <div className="flex flex-wrap gap-1.5">{INTERVALS.map((d) => <button key={d} type="button" aria-pressed={interval === d} className={chip(interval === d)} onClick={() => setEvery(d)}>{intervalLabel(d)}</button>)}</div>
          </fieldset>
          <fieldset className="mb-5">
            <legend className="mb-1.5 text-[13.5px] font-medium">Erstmals fällig</legend>
            <div className="flex flex-wrap gap-1.5">{START.map(([k, l]) => <button key={k} type="button" aria-pressed={start === k} className={chip(start === k)} onClick={() => setStart(k)}>{l}</button>)}</div>
          </fieldset>
          <fieldset className="mb-5">
            <legend className="mb-1.5 text-[13.5px] font-medium">Prüfpunkte <span className="font-normal text-muted">· {controlKindLabel[kind]}</span></legend>
            <ul className="overflow-hidden rounded-lg bg-surface">
              {items.map((it, n) => (
                <li key={it.id} className="flex items-center gap-2 border-t border-line px-3 py-2 first:border-t-0">
                  <span className="w-6 shrink-0 text-center font-mono text-[12.5px] text-muted">{n + 1}</span>
                  <input className="min-h-11 min-w-0 flex-1 bg-transparent text-[14.5px] outline-none focus-visible:underline" value={it.text} aria-label={`Prüfpunkt ${n + 1}`}
                    onChange={(e) => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, text: e.target.value } : y)))} />
                  <button type="button" aria-pressed={it.type === "number"} title="Zahl erfassen (Zählerstand, Menge) statt OK / Mangel"
                    onClick={() => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, type: y.type === "number" ? "check" : "number" } : y)))}
                    className={cx("inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold", it.type === "number" ? "bg-selected text-ink" : "text-muted hover:bg-selected")}>
                    <span className="font-mono">123</span>{it.type === "number" && it.unit ? <span className="font-normal">{it.unit}</span> : <span className="hidden sm:inline">Zahl</span>}
                  </button>
                  <button type="button" aria-pressed={!!it.critical} title="Sicherheitsrelevant: Mangel wird ein kritischer Auftrag"
                    onClick={() => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, critical: !y.critical } : y)))}
                    className={cx("inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold", it.critical ? "bg-[#fbeeee] dark:bg-[#3a2222] text-danger" : "text-muted hover:bg-selected")}>
                    <Icon name="alert" size={16} /><span className="hidden sm:inline">{it.critical ? "kritisch" : "normal"}</span>
                  </button>
                  <button type="button" aria-label={`Prüfpunkt ${n + 1} entfernen`} onClick={() => setItems((x) => x.filter((y) => y.id !== it.id))}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={20} /></button>
                </li>
              ))}
              <li className="flex items-center gap-2 border-t border-line px-3 py-2">
                <Icon name="plus" size={20} className="ml-0.5 text-muted" />
                <input className="min-h-11 min-w-0 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-muted" value={extra} placeholder="Eigenen Prüfpunkt ergänzen"
                  onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addItem(); } }} />
                <Button variant="quiet" onClick={addItem} disabled={extra.trim().length < 3} className="min-h-11 text-[13.5px]">Hinzufügen</Button>
              </li>
            </ul>
            {tried && items.length === 0 && <p role="alert" className="mt-1.5 text-[13.5px] font-medium text-danger">Mindestens ein Prüfpunkt.</p>}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" type="submit" className="w-full sm:w-auto">Kontrolle anlegen</Button>
            <Button variant="quiet" onClick={() => router.back()} className="w-full sm:w-auto">Abbrechen</Button>
          </div>
        </div>
      )}
    </form>
  );
}
