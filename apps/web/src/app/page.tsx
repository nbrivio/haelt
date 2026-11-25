"use client";
import dynamic from "next/dynamic";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DEMO_WEATHER_POINT, demoDecor, demoSchematic, demoSchematicBounds, weatherAlerts, WEATHER_ATTRIBUTION } from "@a-real/data";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { arealElements } from "@/lib/areal";
import { useWeather } from "@/lib/weather";
import { Lockup, Mark, Profile } from "@/components/shell";
import { Empty, LinkButton, Loading } from "@/components/ui";
import { Today } from "@/components/home/today";
import { Inspector } from "@/components/home/inspector";
import { WeatherPill } from "@/components/home/weather";
import { SceneControls } from "@/components/home/scene-controls";
import { hasWebGL, type Rig } from "@/components/stage/model-stage";
import { moodOf, type MoodOverride } from "@/lib/mood";
import { usePersisted } from "@/lib/persist";
import { isLook, paletteOf, type LookId } from "@/lib/look";
import { cx, Icon } from "@/components/ui";
import { useWide } from "@/lib/media";

const SchematicStage = dynamic(() => import("@/components/stage/schematic-stage"), { ssr: false });
const ModelStage = dynamic(() => import("@/components/stage/model-stage"), { ssr: false, loading: () => <div className="absolute inset-0 bg-sky" aria-busy="true" /> });
const RealStage = dynamic(() => import("@/components/stage/real-stage"), { ssr: false, loading: () => <div className="absolute inset-0 bg-sky" aria-busy="true" /> });

/**
 * Die Hauptseite ist das Areal. Desktop und Tablet quer: Bühne mit «Heute» darüber.
 * Handy und Tablet hochkant: «Heute» zuerst, das Areal auf Abruf im Vollbild (ADR 0006/0008, Nachtrag 0.9).
 */
function Areal() {
  const { org, me, members } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const ort = params.get("ort");
  const arealView = params.get("ansicht") === "areal";
  const pushedView = useRef(false);
  // Vorschau der Farbwelten: ?look=modell|himmel|ground&zeit=tag|nacht
  const lookParam = params.get("look");
  const look: LookId = isLook(lookParam) ? lookParam : "standard";
  const zeit = params.get("zeit");
  const wide = useWide();
  const data = useData(async (r) => {
    const [locations, orders, issues, assets, plans] = await Promise.all([r.locations(), r.orders(), r.issues(), r.assets(), r.controlPlans()]);
    return { locations, orders, issues, assets, plans };
  });
  const [picked, setPicked] = useState<string | null>(null);
  const [override, setOverride] = useState<MoodOverride>(() => (zeit === "nacht" ? { night: true } : zeit === "tag" ? { night: false } : {}));
  const [tour, setTour] = usePersisted("kamerafahrt", false);
  const [todayOpen, setTodayOpen] = usePersisted("heute.offen", true);
  const [gl, setGl] = useState<boolean | null>(null);
  const rig = useRef<Rig | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setGl(hasWebGL()); }, []);

  const sites = useMemo(() => (data?.locations ?? []).filter((l) => l.type === "site" && !l.archivedAt), [data]);
  // Eingerichtete (echte) Areale zuerst; die Demo-Anlage ist schematisch.
  const site = sites.find((s) => s.geoSource === "gwr") ?? sites[0];
  const elements = useMemo(() => (data && site ? arealElements(site.id, data.locations, data.orders, data.assets) : []), [data, site]);
  const real = !!site?.point && elements.some((e) => e.location.point);
  const weatherPoint = site?.point ?? (org.isDemo ? DEMO_WEATHER_POINT : null);
  const { weather } = useWeather(weatherPoint);
  const alerts = useMemo(() => (weather ? weatherAlerts(weather) : []), [weather]);
  const mood = useMemo(() => moodOf(weather, new Date(), override), [weather, override]);

  // ?ort= aus Suche oder Liste: Raum → zugehöriges Gebäude
  const fromUrl = useMemo(() => {
    if (!ort || !data) return null;
    for (let l = data.locations.find((x) => x.id === ort); l; l = data.locations.find((x) => x.id === l!.parentId)) {
      if (elements.some((e) => e.id === l.id)) return l.id;
    }
    return null;
  }, [ort, data, elements]);
  const selectedId = picked ?? fromUrl;
  const select = (id: string | null) => { setPicked(id); if (ort) router.replace(wide ? "/" : "/?ansicht=areal", { scroll: false }); };
  const openView = () => { pushedView.current = true; router.push("/?ansicht=areal", { scroll: false }); };
  const closeView = () => {
    setPicked(null);
    if (pushedView.current) { pushedView.current = false; router.back(); } else router.replace("/", { scroll: false });
  };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=dialog]")) setPicked(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const focus = (locationId: string) => {
    if (!data) return;
    for (let l = data.locations.find((x) => x.id === locationId); l; l = data.locations.find((x) => x.id === l!.parentId)) {
      if (elements.some((e) => e.id === l.id)) { setPicked(l.id); if (!wide && !arealView) openView(); return; }
    }
  };

  if (!data) return <div className="grid h-dvh place-items-center"><Loading /></div>;
  if (!site) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-24">
        <Empty title="Noch kein Areal" shape="01-footprint" action={can(me.role, "site.configure") && <LinkButton href="/areal/einrichten" variant="primary">Areal einrichten</LinkButton>}>
          Gib die Adresse ein, wähle die Gebäude auf der Karte und gib ihnen eure Namen. Danach steht dein Areal hier in 3D.
        </Empty>
      </div>
    );
  }

  const selected = elements.find((e) => e.id === selectedId) ?? null;
  const panelLeft = wide && todayOpen;
  const pads = wide ? { padTop: 96, padBottom: 120, padLeft: panelLeft ? 412 : 24, padRight: selected ? 412 : 24 } : { padTop: 76, padBottom: selected ? 260 : 40, padLeft: 0, padRight: 0 };
  const stageProps = { elements, selectedId, onSelect: select, ...pads };
  const today = <Today data={{ ...data, members }} alerts={alerts} onFocus={focus} onCollapse={wide ? () => setTodayOpen(false) : undefined} />;
  const source = real ? "Karte © swisstopo · Gebäude: BFS (GWR)" : "Schematisches Modell, keine amtliche Gebäudegeometrie";
  const openCount = data.orders.filter((o) => o.status !== "completed" && o.status !== "cancelled").length;
  const place = site.point ? site.addresses[0]?.split(",").at(-1)?.trim() ?? site.name : DEMO_WEATHER_POINT.label;
  const night = mood.night && !real && gl;

  const stage = (
    <>
      {real
        ? <RealStage {...stageProps} center={site.point!} />
        : gl === false
          ? <SchematicStage {...stageProps} shapes={demoSchematic} bounds={demoSchematicBounds} />
          : gl && <ModelStage elements={elements} shapes={demoSchematic} decor={demoDecor} bounds={demoSchematicBounds} selectedId={selectedId} onSelect={select} mood={mood} tour={tour} rig={rig} look={look} padBottom={pads.padBottom} padTop={pads.padTop} padLeft={pads.padLeft} padRight={pads.padRight} />}
      {!real && gl && (
        <SceneControls mood={mood} override={override} setOverride={setOverride} tour={tour} setTour={setTour}
          onZoom={(f) => rig.current?.zoom(f)} onReset={() => { rig.current?.reset(); select(null); }}
          className="absolute" style={wide ? { bottom: 24, right: 24 } : { top: 76, right: 12 }} />
      )}
    </>
  );
  const attribution = (className: string) => (
    <p className={cx("pointer-events-none absolute z-[3500] text-[11px] leading-tight text-[#161B19]/70", className)} style={{ color: night ? "#F3F1E8" : undefined }}>
      {source}{weather ? ` · ${WEATHER_ATTRIBUTION}` : ""}
    </p>
  );

  if (!wide) {
    // Handy und Tablet hochkant: Arbeit zuerst. Das Modell lädt erst, wenn es geöffnet wird.
    return (
      <div className="min-h-dvh">
        <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-2xl items-center gap-2 px-3">
            <Lockup org={site.name} demo={org.isDemo} compact />
            <div className="ml-auto flex items-center gap-2">
              <WeatherPill weather={weather} place={place} alert={alerts.length > 0} />
              <Profile />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-2xl px-3 pb-36 pt-3">
          <ArealEntry onOpen={openView} buildings={elements.length} open={openCount} hot={elements.filter((e) => e.status.critical || e.status.overdue).length} />
          {today}
        </main>
        {arealView && (
          <div role="dialog" aria-modal="true" aria-label={`${site.name} in 3D`} className="fixed inset-0 z-[4500] overflow-hidden bg-sky motion-safe:animate-[ar-fade_160ms_ease-out]"
            style={real ? undefined : { background: paletteOf(look, mood.night).bg }}>
            {stage}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[3600] flex items-center gap-2 p-3 pt-[max(env(safe-area-inset-top),12px)]">
              <button type="button" onClick={closeView} className="pointer-events-auto flex h-12 items-center gap-2 rounded-full border border-line bg-surface/95 pl-3 pr-4 text-[15px] font-semibold shadow-[0_6px_18px_rgb(22_27_25/0.15)] backdrop-blur hover:bg-selected">
                <Icon name="chevron-right" size={20} className="rotate-180" />Heute
              </button>
              <span className="pointer-events-auto ml-auto truncate rounded-full border border-line bg-surface/95 px-3 py-2 text-[14px] font-semibold shadow-[0_6px_18px_rgb(22_27_25/0.12)] backdrop-blur">{site.name}</span>
            </div>
            {!selected && attribution("bottom-[max(env(safe-area-inset-bottom),12px)] left-3 max-w-[70vw]")}
            {selected && (
              <div className="absolute inset-x-0 bottom-0 z-[3700] max-h-[62dvh] p-2 pb-[max(env(safe-area-inset-bottom),8px)]">
                <Inspector el={selected} locations={data.locations} orders={data.orders} members={members} onClose={() => select(null)} className="max-h-[calc(62dvh-16px)]" />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-dvh overflow-hidden">
      {/* Bühne */}
      <div className="absolute inset-0 overflow-hidden bg-sky" style={real ? undefined : { background: paletteOf(look, mood.night).bg }}>
        {stage}
        {/* Kopf auf dem Areal */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[3500] flex items-start gap-3 px-6 py-4">
          <div className="pointer-events-auto min-w-0 rounded-full border border-line bg-surface/95 py-2 pl-4 pr-3 shadow-[0_6px_18px_rgb(22_27_25/0.12)] backdrop-blur">
            <Lockup org={site.name} demo={org.isDemo} compact />
          </div>
          <div className="pointer-events-auto ml-auto flex items-center gap-2">
            <WeatherPill weather={weather} place={place} alert={alerts.length > 0} />
            <Profile />
          </div>
        </div>
        {attribution("bottom-5 left-6 max-w-[300px]")}
      </div>

      {/* Heute: links über dem Areal */}
      {todayOpen
        ? <div className="absolute bottom-24 left-6 top-20 z-[3400] w-[380px] overflow-auto overscroll-contain rounded-lg [scrollbar-width:thin] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">{today}</div>
        : (
          <button type="button" onClick={() => setTodayOpen(true)} aria-label="Heute ausklappen"
            className="absolute left-6 top-20 z-[3400] flex h-12 items-center gap-2 rounded-full border border-ground bg-surface pl-4 pr-3 text-[15px] font-semibold shadow-[0_6px_18px_rgb(22_27_25/0.15)] hover:bg-selected">
            Heute<span className="tnum rounded-full bg-ground px-2 text-[13px] text-growth">{openCount}</span>{alerts.length > 0 && <span className="h-2.5 w-2.5 rounded-full bg-signal ring-2 ring-ground" aria-label="Wetterhinweis" />}<Icon name="chevron-right" size={20} />
          </button>
        )}

      {/* Inspector rechts */}
      {selected && <Inspector el={selected} locations={data.locations} orders={data.orders} members={members} onClose={() => select(null)} className="absolute bottom-[172px] right-6 top-20 z-[3600] w-[380px]" />}
    </div>
  );
}

/** Einstieg ins Areal auf dem Handy: eine Zeile, zeigt, wo etwas los ist. */
function ArealEntry({ onOpen, buildings, open, hot }: { onOpen(): void; buildings: number; open: number; hot: number }): ReactNode {
  return (
    <button type="button" onClick={onOpen}
      className="mb-3 flex min-h-14 w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-left transition-colors duration-[120ms] hover:bg-selected">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-ground text-growth"><Mark size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight">Areal in 3D</span>
        <span className="block truncate text-[13px] text-muted">{buildings} {buildings === 1 ? "Gebäude oder Zone" : "Gebäude und Zonen"}{hot ? ` · ${hot} mit Dringendem` : open ? ` · ${open} offen` : " · alles ruhig"}</span>
      </span>
      <Icon name="chevron-right" size={20} className="text-muted" />
    </button>
  );
}

export default function HomePage() {
  return <Suspense fallback={<div className="grid h-dvh place-items-center"><Loading /></div>}><Areal /></Suspense>;
}
