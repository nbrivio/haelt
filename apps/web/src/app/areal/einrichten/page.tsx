"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { can, validateSiteDraft, type GeoPoint, type SiteProblem } from "@a-real/domain";
import { GEO_ATTRIBUTION, GeoServiceError, boundsAround, distanceMeters, isSelectable, type Bounds, type GwrBuilding } from "@a-real/data";
import { useApp, useData } from "@/lib/app";
import { geo, type Footprint } from "@/lib/geo";
import { BackLink, Button, cx, Empty, Field, Icon, inputCls, LinkButton, Loading, Notice, PageHeader, Segmented } from "@/components/ui";
import { AddressSearch } from "@/components/onboarding/address-search";
import { useOnboarding, type PickedBuilding } from "@/components/onboarding/state";
import type { MapTapUnregistered } from "@/components/onboarding/building-map";

const BuildingMap = dynamic(() => import("@/components/onboarding/building-map"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-concrete dark:bg-surface-2 text-[15px] text-muted" aria-busy="true">Karte lädt …</div>,
});

const ZONE_SUGGESTIONS = ["Pausenplatz", "Sportplatz", "Parkplatz", "Grünanlage", "Wege und Zufahrt"];
const fmtArea = (n: number | null) => (n ? `${n.toLocaleString("de-CH")} m²` : null);

export default function NewSitePage() {
  const { repo, me, org, refresh } = useApp();
  const router = useRouter();
  const existing = useData((r) => r.locations());
  const takenCodes = useMemo(() => (existing ?? []).filter((l) => !l.archivedAt).map((l) => l.code), [existing]);
  const ob = useOnboarding(org.id, takenCodes);
  const { state } = ob;

  const [nearby, setNearby] = useState<GwrBuilding[]>([]);
  const [loading, setLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [threeD, setThreeD] = useState(false);
  const [pending, setPending] = useState<MapTapUnregistered | null>(null);
  const [areaQuery, setAreaQuery] = useState<{ bounds: Bounds | null; center: GeoPoint } | null>(null);
  const [lastQueried, setLastQueried] = useState<GeoPoint | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async (b: Bounds, center: GeoPoint) => {
    setLoading(true);
    try {
      const found = await geo().buildingsIn(b);
      setNearby((prev) => {
        const m = new Map(prev.map((x) => [x.egid, x]));
        for (const f of found) m.set(f.egid, f);
        return [...m.values()];
      });
      setGeoError(null);
      setLastQueried(center);
    } catch (e) {
      setGeoError(e instanceof GeoServiceError ? e.message : "Das Gebäuderegister ist gerade nicht erreichbar.");
    } finally {
      setLoading(false);
    }
  }, []);

  const address = state.address;
  const mapSection = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!address) return;
    // Erstabfrage um die gewählte Adresse: 400 × 400 m, eine einzige Anfrage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(boundsAround(address.point, 200), address.point);
  }, [address, load]);

  // Gewählte Zeile sichtbar machen
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  useEffect(() => {
    if (!focusKey) return;
    // Nur wenn Karte und Liste nebeneinander stehen; auf dem Handy bleibt die Karte im Blick.
    if (matchMedia("(min-width: 1024px)").matches) {
      rowRefs.current.get(focusKey)?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    const t = setTimeout(() => setFocusKey(null), 1600);
    return () => clearTimeout(t);
  }, [focusKey]);

  const check = useMemo(() => validateSiteDraft(ob.draft, existing ?? []), [ob.draft, existing]);
  const problems: SiteProblem[] = check.ok ? [] : check.problems;
  const problemFor = (target: string, field?: SiteProblem["field"]) =>
    showErrors ? problems.find((p) => p.target === target && (!field || p.field === field))?.message ?? null : null;

  if (!can(me.role, "site.configure")) {
    return <Empty title="Das Areal richtet die Leitung ein" shape="01-footprint">Bitte die Leitung Hauswartung, Gebäude hinzuzufügen.</Empty>;
  }
  if (!existing) return <Loading />;

  const pickedByEgid = new Map(state.buildings.filter((b) => b.egid).map((b) => [b.egid!, b]));
  const pickGwr = (b: GwrBuilding, extra?: { footprint: Footprint | null; height: number | null }) => {
    const hit = pickedByEgid.get(b.egid);
    if (hit) { setFocusKey(hit.key); return; }
    ob.toggleGwr(b, extra);
    setFocusKey(`g-${b.egid}`);
    setPending(null);
  };
  const origin = address?.point;
  const listed = nearby.filter(isSelectable).sort((a, b) => (origin ? distanceMeters(a.point, origin) - distanceMeters(b.point, origin) : 0));
  const canSearchHere = areaQuery?.bounds && lastQueried && distanceMeters(areaQuery.center, lastQueried) > 120;
  const nB = state.buildings.length, nZ = state.zones.length;
  const lastPicked = state.buildings.at(-1);

  const save = async () => {
    setShowErrors(true);
    setSaveError(null);
    if (!check.ok) { setSaveError(problems[0]?.message ?? "Bitte Angaben prüfen."); return; }
    setSaving(true);
    const res = await repo.createSite(ob.draft, me);
    setSaving(false);
    if (!res.ok) { setSaveError(res.message ?? "Das Areal konnte nicht angelegt werden."); return; }
    ob.reset();
    refresh();
    router.push("/areal");
  };

  return (
    <div>
      <BackLink href="/areal">Gebäude und Räume</BackLink>
      <PageHeader title="Areal einrichten">
        {(state.address || nB || nZ) ? <Button variant="quiet" onClick={() => { ob.reset(); setNearby([]); setLastQueried(null); setShowErrors(false); }}><Icon name="sync" size={20} />Neu beginnen</Button> : null}
      </PageHeader>
      {ob.restored && <Notice>Dein Entwurf von vorhin ist wiederhergestellt.</Notice>}

      <ol className="mb-8 grid grid-cols-3 gap-2" aria-label="Ablauf">
        {[["Adresse", !!state.address], ["Gebäude wählen", nB > 0], ["Benennen und bestätigen", false]].map(([label, done], n) => {
          const current = n === (state.address ? (nB ? 2 : 1) : 0);
          return (
            <li key={String(label)} aria-current={current ? "step" : undefined} className="min-w-0">
              <span className={cx("block h-1 rounded-full", done ? "bg-ground" : current ? "bg-growth" : "bg-line")} />
              <span className={cx("mt-2 block truncate text-[13px]", current ? "font-semibold text-ink" : "text-muted")}><span className="tnum">{n + 1}</span> {String(label)}</span>
            </li>
          );
        })}
      </ol>

      <div className="mb-6 max-w-xl"><AddressSearch value={state.address} onSelect={(a) => {
        ob.setAddress(a); setPending(null);
        // Auf kleinen Bildschirmen direkt zur Karte, damit der nächste Schritt sichtbar ist.
        if (a && !matchMedia("(min-width: 1024px)").matches) setTimeout(() => mapSection.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 50);
      }} /></div>

      {!state.address ? (
        <Empty title="Mit der Adresse beginnen" shape="01-footprint">
          Danach zeigt die Karte die Gebäude aus dem amtlichen Register. Du tippst an, welche dazugehören, und gibst ihnen eure Namen.
        </Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Karte oder Liste */}
          <section ref={mapSection} aria-label="Gebäude in der Umgebung" className="min-w-0 scroll-mt-20">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Segmented<"map" | "list"> label="Ansicht" value={view} options={[["map", "Karte"], ["list", "Liste"]]} onChange={setView} />
              {view === "map" && (
                <button type="button" aria-pressed={threeD} onClick={() => setThreeD((v) => !v)}
                  className={cx("inline-flex min-h-12 items-center gap-1.5 rounded-md border px-3 text-[14px] font-semibold transition-colors duration-[120ms]", threeD ? "border-ground bg-selected text-ink" : "border-control bg-surface text-ink hover:bg-selected")}>
                  <Icon name="building" size={20} />3D-Vorschau
                </button>
              )}
              <span className="ml-auto text-[13px] text-muted" aria-live="polite">
                {loading ? "Gebäuderegister wird abgefragt …" : `${listed.length} Gebäude im Register`}
              </span>
            </div>
            {geoError && <Notice tone="warning">{geoError} Gebäude ohne Register lassen sich trotzdem von Hand ergänzen.</Notice>}

            <div hidden={view !== "map"} className="relative h-[52dvh] min-h-[320px] overflow-hidden rounded-lg border border-line lg:h-[min(640px,calc(100dvh-280px))]">
              <BuildingMap
                center={state.address.point}
                buildings={nearby}
                picked={state.buildings}
                threeD={threeD}
                onTap={(t) => (t.kind === "gwr" ? pickGwr(t.building, { footprint: t.footprint, height: t.height }) : setPending(t))}
                onFootprint={(k, footprint, height) => ob.updateBuilding(k, { footprint, height })}
                onViewChange={(bounds, center) => setAreaQuery({ bounds, center })}
              />
              {(canSearchHere || (areaQuery && !areaQuery.bounds)) && (
                <div className="absolute inset-x-0 top-3 flex justify-center">
                  {areaQuery?.bounds ? (
                    <button type="button" onClick={() => void load(areaQuery.bounds!, areaQuery.center)} disabled={loading}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ground px-4 text-[14px] font-semibold text-concrete shadow-[0_4px_16px_rgb(22_27_25/0.25)]">
                      <Icon name="search" size={20} />In diesem Ausschnitt suchen
                    </button>
                  ) : (
                    <span className="rounded-full bg-surface px-4 py-2 text-[13px] font-semibold shadow-[0_4px_16px_rgb(22_27_25/0.15)]">Für weitere Gebäude näher heranzoomen</span>
                  )}
                </div>
              )}
              {threeD && <span className="absolute bottom-8 left-2 rounded-sm bg-surface/90 px-2 py-1 text-[12px] text-muted">Vorschau aus Höhen der swisstopo-Grundkarte, kein Gebäudemodell</span>}
            </div>

            {view === "list" && (
              <ul className="max-h-[60dvh] divide-y divide-line overflow-auto rounded-lg border border-line bg-surface" aria-label="Gebäude im Register, nach Distanz zur Adresse">
                {listed.length === 0 && <li className="px-4 py-6 text-center text-[14px] text-muted">{loading ? "Lädt …" : "Keine Gebäude im Register gefunden."}</li>}
                {listed.map((b) => {
                  const on = pickedByEgid.has(b.egid);
                  return (
                    <li key={b.egid}>
                      <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-selected">
                        <input type="checkbox" className="h-5 w-5 accent-[var(--ar-ground)]" checked={on}
                          onChange={() => (on ? ob.removeBuilding(pickedByEgid.get(b.egid)!.key) : pickGwr(b))} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold">{b.addresses[0]?.split(",")[0] ?? `EGID ${b.egid}`}{b.officialName && <span className="font-normal text-muted"> · {b.officialName}</span>}</span>
                          <span className="block truncate text-[13px] text-muted">{[b.category, fmtArea(b.area), b.addresses.length > 1 ? `${b.addresses.length} Eingänge` : null, origin ? `${Math.round(distanceMeters(b.point, origin))} m` : null].filter(Boolean).join(" · ")}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-2 min-h-5 text-[15px] font-semibold lg:hidden" aria-live="polite">
              {lastPicked ? `${lastPicked.code} · ${lastPicked.name || "ohne Namen"} ist gewählt` : ""}
            </p>
            <p className="mt-2 text-[12px] text-muted">{GEO_ATTRIBUTION}. Amtliche Angaben, abgerufen {new Date().toLocaleDateString("de-CH")}.</p>
          </section>

          {/* Auswahl, Zonen, Bestätigen */}
          <aside className="flex min-w-0 flex-col gap-6" aria-label="Auswahl">
            {pending && (
              <div role="status" className="rounded-lg border border-l-4 border-line border-l-warning bg-surface p-4">
                <p className="text-[15px] font-semibold">Kein Eintrag im Gebäuderegister</p>
                <p className="mt-1 text-[14px] text-muted">Kleinbauten wie Unterstände oder Pavillons fehlen dort oft. Du kannst das Gebäude trotzdem übernehmen, dann ohne EGID.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="primary" onClick={() => { ob.addManual(pending.point, pending.footprint, pending.height); setPending(null); }}><Icon name="plus" size={20} />Ohne EGID übernehmen</Button>
                  <Button variant="quiet" onClick={() => setPending(null)}>Verwerfen</Button>
                </div>
              </div>
            )}

            <section>
              <h2 className="mb-3 flex items-center gap-2 text-[18px] font-semibold"><Icon name="building" size={20} />Gebäude <span className="tnum font-normal text-muted">{nB}</span></h2>
              {problemFor("site", "list") && <p role="alert" className="mb-2 px-1 text-[13px] font-semibold text-danger">{problemFor("site", "list")}</p>}
              {nB === 0 ? (
                <p className="rounded-lg border border-dashed border-control px-4 py-5 text-[15px] text-muted">Tippe auf der Karte die Gebäude an, die ihr betreut. Jedes bekommt hier euren Namen und einen Code.</p>
              ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {state.buildings.map((b) => (
                    <BuildingRow key={b.key} b={b} focus={focusKey === b.key} rowRef={(n) => { if (n) rowRefs.current.set(b.key, n); else rowRefs.current.delete(b.key); }}
                      nameError={problemFor(b.key, "name")} codeError={problemFor(b.key, "code") ?? problemFor(b.key, "egid")}
                      onChange={(p) => ob.updateBuilding(b.key, p)} onRemove={() => ob.removeBuilding(b.key)} />
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-3 flex items-center gap-2 text-[18px] font-semibold"><Icon name="grounds" size={20} />Aussenzonen <span className="tnum font-normal text-muted">{nZ}</span></h2>
              {nZ > 0 && (
                <ul className="mb-3 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {state.zones.map((z) => (
                    <li key={z.key} className="flex items-start gap-2 p-3">
                      <CodeInput value={z.code} onChange={(code) => ob.updateZone(z.key, { code })} error={problemFor(z.key, "code")} label={`Code für ${z.name || "Aussenzone"}`} />
                      <div className="min-w-0 flex-1">
                        <input className={inputCls} value={z.name} onChange={(e) => ob.updateZone(z.key, { name: e.target.value })} placeholder="z. B. Pausenplatz" aria-label="Name der Aussenzone" aria-invalid={!!problemFor(z.key, "name")} />
                        {problemFor(z.key, "name") && <p role="alert" className="mt-1 text-[13px] font-semibold text-danger">{problemFor(z.key, "name")}</p>}
                      </div>
                      <IconRemove label={`${z.name || "Aussenzone"} entfernen`} onClick={() => ob.removeZone(z.key)} />
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {ZONE_SUGGESTIONS.filter((s) => !state.zones.some((z) => z.name === s)).map((s) => (
                  <button key={s} type="button" onClick={() => ob.addZone(s)} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-control bg-surface pl-2 pr-3 text-[14px] font-medium hover:bg-selected">
                    <Icon name="plus" size={16} />{s}
                  </button>
                ))}
                <button type="button" onClick={() => ob.addZone("")} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-dashed border-control pl-2 pr-3 text-[14px] font-medium text-muted hover:text-ink">
                  <Icon name="plus" size={16} />Eigene Zone
                </button>
              </div>
            </section>

            <section className="rounded-lg border border-line bg-surface p-4 md:p-5">
              <h2 className="mb-4 flex items-center gap-2 text-[18px] font-semibold"><Icon name="areal" size={20} />Areal</h2>
              <Field label="Name" error={problemFor("site", "name")}>
                <input className={inputCls} value={state.siteName} onChange={(e) => ob.setSite({ siteName: e.target.value })} placeholder="z. B. Schulanlage Seefeld" />
              </Field>
              <Field label="Code" hint="Kurz und eindeutig, erscheint auf Etiketten." error={problemFor("site", "code")}>
                <input className={`${inputCls} font-mono uppercase`} value={state.siteCode} onChange={(e) => ob.setSite({ siteCode: e.target.value.toUpperCase() })} maxLength={16} />
              </Field>
              <p className="mb-4 text-[13px] text-muted">{state.address.label}</p>
              {saveError && <Notice tone="danger">{saveError}</Notice>}
              <Button variant="primary" className="w-full" onClick={() => void save()} disabled={saving}>
                <Icon name="check" size={20} />{saving ? "Wird angelegt …" : `Areal anlegen${nB + nZ ? ` · ${[nB && `${nB} Gebäude`, nZ && `${nZ} ${nZ === 1 ? "Zone" : "Zonen"}`].filter(Boolean).join(", ")}` : ""}`}
              </Button>
              <LinkButton href="/areal" variant="quiet" className="mt-2 w-full">Später weitermachen</LinkButton>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

function BuildingRow({ b, focus, rowRef, nameError, codeError, onChange, onRemove }: {
  b: PickedBuilding; focus: boolean; rowRef(n: HTMLLIElement | null): void; nameError: string | null; codeError: string | null;
  onChange(p: Partial<PickedBuilding>): void; onRemove(): void;
}) {
  const meta = b.egid
    ? [`EGID ${b.egid}`, b.gwr?.category, fmtArea(b.gwr?.area ?? null)].filter(Boolean).join(" · ")
    : "Ohne EGID · von Hand ergänzt";
  return (
    <li ref={rowRef} className={`p-3 transition-colors duration-[320ms] ${focus ? "bg-selected" : ""}`}>
      <div className="flex items-start gap-2">
        <CodeInput value={b.code} onChange={(code) => onChange({ code })} error={codeError} label={`Code für ${b.name || "Gebäude"}`} />
        <div className="min-w-0 flex-1">
          <input className={inputCls} value={b.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="z. B. Altes Schulhaus"
            aria-label={`Name für ${b.addresses[0] ?? "Gebäude"}`} aria-invalid={!!nameError} />
          {nameError && <p role="alert" className="mt-1 text-[13px] font-semibold text-danger">{nameError}</p>}
        </div>
        <IconRemove label={`${b.name || "Gebäude"} entfernen`} onClick={onRemove} />
      </div>
      <p className="mt-1.5 pl-[84px] text-[13px] leading-snug text-muted">
        {b.addresses.length > 0 && <span className="block truncate" title={b.addresses.join(" · ")}>{b.addresses.length > 1 ? `${b.addresses[0]} + ${b.addresses.length - 1} ${b.addresses.length === 2 ? "weiterer Eingang" : "weitere Eingänge"}` : b.addresses[0]}</span>}
        <span className="block">{meta}</span>
      </p>
    </li>
  );
}

function CodeInput({ value, onChange, error, label }: { value: string; onChange(v: string): void; error: string | null; label: string }) {
  return (
    <div className="w-[76px] shrink-0">
      <input className={`${inputCls} px-2 text-center font-mono text-[14px] uppercase`} value={value} maxLength={16} aria-label={label}
        aria-invalid={!!error} title={error ?? undefined} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      {error && <p role="alert" className="mt-1 text-[11px] font-semibold leading-tight text-danger">{error}</p>}
    </div>
  );
}
function IconRemove({ label, onClick }: { label: string; onClick(): void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid h-12 w-12 shrink-0 place-items-center rounded-md text-muted hover:bg-selected hover:text-danger">
      <Icon name="close" size={20} />
    </button>
  );
}
