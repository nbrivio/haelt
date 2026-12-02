"use client";
import { useMemo, useState } from "react";
import { can, nextChildCode, nextCode, SiteLink, type Location, type LocationInput } from "@a-real/domain";
import type { AddressHit } from "@a-real/data";
import { useApp, useData } from "@/lib/app";
import { AddressSearch } from "@/components/onboarding/address-search";
import { AliasSheet } from "@/components/aliases";
import { Sheet } from "@/components/sheet";
import { BackLink, Button, cx, Empty, Field, Icon, inputCls, LinkButton, Loading, Notice, PageHeader, Section, type IconName } from "@/components/ui";

const typeLabel: Record<Location["type"], string> = { site: "Areal", building: "Gebäude", zone: "Aussenzone", floor: "Stockwerk", room: "Raum oder Platz" };
const typeIcon: Record<Location["type"], IconName> = { site: "areal", building: "building", zone: "grounds", floor: "room", room: "room" };
const fmtPoint = (p: { lat: number; lon: number }) => `${p.lat.toFixed(4)} N · ${p.lon.toFixed(4)} E`;
const mapLink = (p: { lat: number; lon: number }) => `https://map.geo.admin.ch/#/map?swisssearch=${p.lat},${p.lon}&zoom=10`;

type Editing = { mode: "edit"; loc: Location } | { mode: "new"; type: LocationInput["type"]; parentId: string } | null;

/**
 * Areal verwalten (ADR 0024): Adresse und Lage des Areals, Gebäude und Aussenzonen, Räume und Plätze.
 * Nach dem Einrichten ändert sich ein Areal: ein Pavillon kommt dazu, ein Zimmer wird zum Werkraum.
 * Gebäude und Zonen: Leitung. Räume und Plätze: auch die Hauswartung.
 */
export default function ManageArealPage() {
  const { me } = useApp();
  const data = useData((r) => r.locations());
  const [editing, setEditing] = useState<Editing>(null);
  const [aliases, setAliases] = useState<Location | null>(null);
  const live = useMemo(() => (data ?? []).filter((l) => !l.archivedAt), [data]);
  const archived = useMemo(() => (data ?? []).filter((l) => l.archivedAt && l.type !== "site"), [data]);
  if (!data) return <Loading />;
  const lead = can(me.role, "site.configure");
  if (!can(me.role, "location.edit")) return <Empty title="Das Areal verwaltet die Leitung" action={<BackLink href="/areal">Zum Areal</BackLink>} />;
  const site = live.find((l) => l.type === "site");
  if (!site) return <Empty title="Noch kein Areal" action={lead && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>Zuerst die Adresse eingeben und die Gebäude wählen.</Empty>;
  const tops = live.filter((l) => l.parentId === site.id).sort((a, b) => a.code.localeCompare(b.code, "de"));
  const inside = (id: string) => live.filter((l) => l.parentId === id).sort((a, b) => a.code.localeCompare(b.code, "de", { numeric: true }));

  return (
    <>
      <BackLink href="/areal">Areal</BackLink>
      <PageHeader title="Areal verwalten" eyebrow={site.name} />

      <SiteCard site={site} editable={lead} />
      <TeamLinks site={site} editable={lead} />

      <Section title="Gebäude und Aussenzonen" aside={lead ? (
        <span className="flex gap-3">
          <button type="button" onClick={() => setEditing({ mode: "new", type: "building", parentId: site.id })} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-control px-3 text-[13.5px] font-semibold text-ink hover:bg-selected"><Icon name="plus" size={16} />Gebäude</button>
          <button type="button" onClick={() => setEditing({ mode: "new", type: "zone", parentId: site.id })} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-control px-3 text-[13.5px] font-semibold text-ink hover:bg-selected"><Icon name="plus" size={16} />Aussenzone</button>
        </span>) : undefined}>
        <ol className="grid gap-4">
          {tops.map((t) => (
            <li key={t.id} className="overflow-hidden rounded-lg border border-line bg-surface">
              <div className="flex items-center gap-3 px-4 py-3">
                <Icon name={typeIcon[t.type]} size={20} className="shrink-0 text-muted" />
                <span className="rounded-sm bg-ground px-1.5 py-0.5 font-mono text-[12px] text-growth">{t.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{t.name}</span>
                  <span className="block truncate text-[12.5px] text-muted">{[t.addresses?.[0], t.egid ? `EGID ${t.egid}` : null, t.aliases?.length ? `Rufnamen: ${t.aliases.join(", ")}` : null].filter(Boolean).join(" · ") || typeLabel[t.type]}</span>
                </span>
                <button type="button" onClick={() => setAliases(t)} className="hidden min-h-11 rounded-full px-3 text-[13.5px] font-semibold text-muted hover:bg-selected hover:text-ink sm:block">Rufnamen</button>
                {lead && <button type="button" onClick={() => setEditing({ mode: "edit", loc: t })} aria-label={`${t.name} bearbeiten`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="edit" size={20} /></button>}
              </div>
              <ul className="border-t border-line">
                {inside(t.id).flatMap((r) => [r, ...inside(r.id)]).map((r) => (
                  <li key={r.id} className={cx("flex items-center gap-3 border-t border-line py-1 pl-11 pr-2 first:border-t-0", r.parentId !== t.id && "pl-16")}>
                    <span className="w-24 shrink-0 truncate font-mono text-[12px] text-muted">{r.code}</span>
                    <span className="min-w-0 flex-1 truncate">{r.name}{r.aliases?.length ? <span className="text-muted"> · {r.aliases.join(", ")}</span> : null}</span>
                    <button type="button" onClick={() => setEditing({ mode: "edit", loc: r })} aria-label={`${r.name} bearbeiten`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="edit" size={16} /></button>
                  </li>
                ))}
                <li className="border-t border-line first:border-t-0">
                  <button type="button" onClick={() => setEditing({ mode: "new", type: "room", parentId: t.id })} className="flex min-h-12 w-full items-center gap-2 pl-11 text-left text-[14.5px] font-semibold text-muted hover:bg-selected hover:text-ink">
                    <Icon name="plus" size={16} />{t.type === "zone" ? "Platz hinzufügen" : "Raum hinzufügen"}
                  </button>
                </li>
              </ul>
            </li>
          ))}
        </ol>
      </Section>

      {archived.length > 0 && (
        <Section title="Archiviert" aside={`${archived.length}`}>
          <ul className="grid gap-1 px-1">
            {archived.map((a) => (
              <li key={a.id} className="flex items-center gap-3 text-[14.5px] text-muted">
                <span className="w-24 font-mono text-[12px]">{a.code}</span><span className="min-w-0 flex-1 truncate">{a.name}</span>
                {(lead || a.type === "room") && <RestoreButton loc={a} />}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {lead && <p className="mt-10 text-[13.5px] text-muted">Ein zweites Areal (z. B. ein weiteres Schulhaus)? <a href="/areal/einrichten" className="font-semibold text-ink underline underline-offset-4">Weiteres Areal einrichten</a></p>}

      {editing && <LocationSheet key={editing.mode === "edit" ? editing.loc.id : `${editing.type}-${editing.parentId}`} editing={editing} all={data} onClose={() => setEditing(null)} />}
      {aliases && <AliasSheet location={aliases} onClose={() => setAliases(null)} />}
    </>
  );
}

/** Areal: Name, Adresse und Lage (Ortsplatz). Die Lage steuert Wetter und Kartenausschnitt. */
function SiteCard({ site, editable }: { site: Location; editable: boolean }) {
  const { repo, me, refresh, org } = useApp();
  const [name, setName] = useState(site.name);
  const [hit, setHit] = useState<AddressHit | null>(null);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = async () => {
    setError(null); setSaved(false);
    const res = await repo.updateLocation(site.id, site.version, {
      ...(name.trim() !== site.name ? { name: name.trim() } : {}),
      ...(hit ? { addresses: [hit.label], point: hit.point } : {}),
    }, me);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    setHit(null); setChanging(false); setSaved(true); refresh();
  };
  const dirty = name.trim() !== site.name || !!hit;
  return (
    <section className="mb-10 overflow-hidden rounded-lg bg-stage text-stage-text">
      <div className="grid gap-6 p-5 md:grid-cols-[1fr_auto] md:p-7">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[13.5px] text-stage-muted"><span className="rounded-sm bg-lime px-1.5 py-0.5 font-mono text-[12px] text-[#0A2724]">{site.code}</span>Areal</p>
          {editable ? (
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Name des Areals"
              className="mt-3 w-full border-b border-dashed border-stage-line bg-transparent pb-1 font-display text-[30px] font-normal leading-tight tracking-[-0.02em] outline-none focus:border-lime" />
          ) : <h2 className="mt-3 font-display text-[30px] leading-tight">{site.name}</h2>}
          <p className="mt-4 text-[12.5px] uppercase tracking-[0.08em] text-stage-dim">Adresse</p>
          <p className="mt-1 text-[16px]">{hit?.label ?? site.addresses?.[0] ?? "Keine Adresse"}</p>
          {editable && !changing && <button type="button" onClick={() => setChanging(true)} className="mt-2 min-h-11 text-[14.5px] font-semibold text-lime underline underline-offset-4">{site.addresses?.[0] ? "Adresse ändern" : "Adresse hinterlegen"}</button>}
          {!editable && <p className="mt-2 text-[13.5px] text-stage-muted">Adresse und Lage hinterlegt die Leitung{org.isDemo ? ". In der Demo: oben rechts zu M. Keller wechseln." : "."}</p>}
          {changing && (
            <div className="mt-3 rounded-md bg-canvas p-3 text-ink">
              <AddressSearch value={hit} onSelect={setHit} />
              <p className="mt-2 text-[12.5px] text-muted">Die Lage des Areals (Wetter, Karte) folgt der Adresse. Gebäude bleiben, wo sie sind.</p>
            </div>
          )}
        </div>
        <div className="font-mono text-[12.5px] text-stage-muted md:text-right">
          <p className="uppercase tracking-[0.08em] text-stage-dim">Lage</p>
          {(hit?.point ?? site.point) ? (
            <>
              <p className="mt-1 text-[14.5px] text-stage-text">{fmtPoint((hit?.point ?? site.point)!)}</p>
              <a href={mapLink((hit?.point ?? site.point)!)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-4">Auf der Landeskarte<Icon name="arrow-right" size={16} /></a>
            </>
          ) : <p className="mt-1">noch nicht verortet</p>}
        </div>
      </div>
      {(error || dirty || saved) && (
        <div className="flex flex-wrap items-center gap-3 border-t border-stage-line px-5 py-3 md:px-7">
          {error && <p role="alert" className="font-semibold text-hazard">{error}</p>}
          {saved && !dirty && <p role="status" className="text-stage-muted">Gespeichert.</p>}
          {dirty && <>
            <button type="button" onClick={() => void save()} className="min-h-11 rounded-full bg-lime px-5 font-semibold text-[#0A2724]">Speichern</button>
            <button type="button" onClick={() => { setName(site.name); setHit(null); setChanging(false); }} className="min-h-11 px-3 font-semibold text-stage-muted">Verwerfen</button>
          </>}
        </div>
      )}
    </section>
  );
}

/** Absprünge fürs ganze Team (ADR 0028): erscheinen bei allen auf «Start». Nur https. */
function TeamLinks({ site, editable }: { site: Location; editable: boolean }) {
  const { repo, me, refresh } = useApp();
  const links = site.links ?? [];
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("https://");
  const [error, setError] = useState<string | null>(null);
  const save = async (next: SiteLink[]) => {
    setError(null);
    const res = await repo.updateLocation(site.id, site.version, { links: next }, me);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return false; }
    refresh(); return true;
  };
  const add = async () => {
    const parsed = SiteLink.safeParse({ title, url });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Prüfen"); return; }
    if (await save([...links, parsed.data])) { setTitle(""); setUrl("https://"); }
  };
  const move = (i: number, d: -1 | 1) => { const n = [...links]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x!); void save(n); };
  return (
    <div id="absprunge" className="scroll-mt-24">
      <Section title="Schnellzugriff fürs Team" aside={`${links.length} von 12`}>
        <p className="-mt-1 mb-3 text-[13.5px] text-muted">Erscheinen bei allen auf «Start», z. B. Gebäudeleittechnik, Schulkalender, Bestellshop. Jede Person kann eigene ergänzen.</p>
        {links.length > 0 && (
          <ul className="mb-4 border-t border-line">
            {links.map((l, i) => (
              <li key={`${l.url}-${i}`} className="flex items-center gap-2 border-b border-line py-1.5 pl-1">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{l.title}</span><span className="block truncate font-mono text-[12px] text-muted">{l.url}</span></span>
                {editable && <>
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${l.title} nach vorne`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected disabled:opacity-30"><Icon name="arrow-right" size={16} className="-rotate-90" /></button>
                  <button type="button" disabled={i === links.length - 1} onClick={() => move(i, 1)} aria-label={`${l.title} nach hinten`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected disabled:opacity-30"><Icon name="arrow-right" size={16} className="rotate-90" /></button>
                  <button type="button" onClick={() => void save(links.filter((_, k) => k !== i))} aria-label={`${l.title} entfernen`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={20} /></button>
                </>}
              </li>
            ))}
          </ul>
        )}
        {editable ? (
          <div className="grid items-start gap-x-3 sm:grid-cols-[1fr_1.6fr_auto]">
            <Field label="Name"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Heizung" maxLength={40} /></Field>
            <Field label="Adresse" error={error}><input className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" spellCheck={false} aria-invalid={!!error} /></Field>
            <Button className="sm:mt-[26px]" onClick={() => void add()} disabled={!title.trim() || url.trim().length < 12 || links.length >= 12}><Icon name="plus" size={20} />Hinzufügen</Button>
          </div>
        ) : !links.length ? <p className="text-[14.5px] text-muted">Noch keine. Die Leitung kann hier Links hinterlegen.</p> : null}
      </Section>
    </div>
  );
}

function RestoreButton({ loc }: { loc: Location }) {
  const { repo, me, refresh } = useApp();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      {error && <span className="text-[12.5px] text-danger">{error}</span>}
      <button type="button" onClick={async () => { const r = await repo.updateLocation(loc.id, loc.version, { archived: false }, me); if (r.ok) refresh(); else setError(r.message ?? "Nicht möglich"); }}
        className="min-h-11 rounded-full px-3 text-[13.5px] font-semibold hover:bg-selected hover:text-ink">Zurückholen</button>
    </>
  );
}

/** Ort anlegen oder ändern. Gebäude: Adresse aus dem amtlichen Verzeichnis (mit EGID, wenn vorhanden). */
function LocationSheet({ editing, all, onClose }: { editing: NonNullable<Editing>; all: Location[]; onClose(): void }) {
  const { repo, me, refresh } = useApp();
  const live = all.filter((l) => !l.archivedAt);
  const taken = live.map((l) => l.code);
  const loc = editing.mode === "edit" ? editing.loc : null;
  const type = (loc ? loc.type : editing.mode === "new" ? editing.type : "room") as LocationInput["type"];
  const parentOf = loc?.parentId ?? (editing.mode === "new" ? editing.parentId : "");
  const parentLoc = live.find((l) => l.id === parentOf);
  const [name, setName] = useState(loc?.name ?? "");
  const [code, setCode] = useState(loc?.code ?? (type === "building" ? nextCode("B", taken) : type === "zone" ? nextCode("Z", taken) : parentLoc ? nextChildCode(parentLoc, taken) : ""));
  const [parentId, setParentId] = useState(parentOf);
  const [hit, setHit] = useState<AddressHit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const site = live.find((l) => l.type === "site");
  const parents = type === "room" ? live.filter((l) => l.type === "building" || l.type === "zone" || l.type === "floor") : [];
  const lead = can(me.role, "site.configure");
  const placed = type === "building" || type === "zone";

  const save = async () => {
    setBusy(true); setError(null);
    const geo = hit ? { point: hit.point, addresses: [hit.label], ...(type === "building" && hit.egid ? { egid: hit.egid } : {}) } : {};
    const res = loc
      ? await repo.updateLocation(loc.id, loc.version, { name: name.trim(), code: code.trim(), ...(type === "room" && parentId !== loc.parentId ? { parentId } : {}), ...geo }, me)
      : await repo.createLocation({ parentId: placed ? site!.id : parentId, type, name: name.trim(), code: code.trim(), ...geo }, me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
    refresh(); onClose();
  };
  const archive = async () => {
    if (!loc || !window.confirm(`${loc.name} archivieren? Der Verlauf bleibt erhalten.`)) return;
    setBusy(true); setError(null);
    const res = await repo.updateLocation(loc.id, loc.version, { archived: true }, me);
    setBusy(false);
    if (!res.ok) { setError(res.message ?? "Nicht archiviert."); return; }
    refresh(); onClose();
  };
  const title = `${typeLabel[type]} ${loc ? "bearbeiten" : "hinzufügen"}`;
  return (
    <Sheet title={title} onClose={onClose}
      footer={<div className="flex flex-wrap gap-2">
        <Button variant="primary" className="flex-1" disabled={busy || !name.trim() || !code.trim()} onClick={() => void save()}>{busy ? "Speichert …" : "Speichern"}</Button>
        {loc && (type === "room" || lead) && <Button variant="quiet" className="!text-danger" disabled={busy} onClick={() => void archive()}>Archivieren</Button>}
      </div>}>
      <div className="px-2 pt-2">
        {error && <Notice tone="danger">{error}</Notice>}
        {type === "room" && !loc && parentLoc && <p className="mb-4 text-[14.5px] text-muted">in <span className="font-mono">{parentLoc.code}</span> {parentLoc.name}</p>}
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} data-autofocus
          placeholder={type === "building" ? "z. B. Pavillon" : type === "zone" ? "z. B. Pausenplatz" : "z. B. Zimmer 104, Werkraum, Velounterstand"} /></Field>
        <Field label="Code" hint="kurz, eindeutig, steht auf Etiketten und im Plan"><input className={cx(inputCls, "font-mono")} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
        {type === "room" && loc && parents.length > 1 && (
          <Field label="Liegt in">
            <select className={inputCls} value={parentId} onChange={(e) => setParentId(e.target.value)}>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
            </select>
          </Field>
        )}
        {placed && (
          <div className="mb-5">
            <p className="mb-1.5 text-[13.5px] font-medium">Adresse <span className="font-normal text-muted">{loc?.addresses?.[0] ? `jetzt: ${loc.addresses[0]}` : "freiwillig, setzt die Lage"}</span></p>
            <AddressSearch value={hit} onSelect={setHit} />
            {hit && <p className="mt-1.5 text-[12.5px] text-muted">{fmtPoint(hit.point)}{type === "building" && hit.egid ? ` · amtliches Gebäude, EGID ${hit.egid}` : ""}</p>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
