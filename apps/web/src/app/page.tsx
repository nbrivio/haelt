"use client";
import dynamic from "next/dynamic";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DEMO_WEATHER_POINT, demoDecor, demoSchematic, demoSchematicBounds, weatherAlerts, WEATHER_ATTRIBUTION } from "@a-real/data";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { arealElements } from "@/lib/areal";
import { useWeather } from "@/lib/weather";
import { Lockup, Profile } from "@/components/shell";
import { Empty, LinkButton, Loading } from "@/components/ui";
import { Today } from "@/components/home/today";
import { Inspector } from "@/components/home/inspector";
import { WeatherPill } from "@/components/home/weather";
import { SceneControls } from "@/components/home/scene-controls";
import { hasWebGL, type Rig } from "@/components/stage/model-stage";
import { moodOf, type MoodOverride } from "@/lib/mood";
import { usePersisted } from "@/lib/persist";
import { isLook, paletteOf, type LookId } from "@/lib/look";
import { Icon } from "@/components/ui";

const SchematicStage = dynamic(() => import("@/components/stage/schematic-stage"), { ssr: false });
const ModelStage = dynamic(() => import("@/components/stage/model-stage"), { ssr: false, loading: () => <div className="absolute inset-0 bg-sky" aria-busy="true" /> });
const RealStage = dynamic(() => import("@/components/stage/real-stage"), { ssr: false, loading: () => <div className="absolute inset-0 bg-sky" aria-busy="true" /> });

function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

/** Die Hauptseite ist das Areal. Alles andere legt sich darüber. */
function Areal() {
  const { org, me, members } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const ort = params.get("ort");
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
  const select = (id: string | null) => { setPicked(id); if (ort) router.replace("/", { scroll: false }); };
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=dialog]")) setPicked(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const focus = (locationId: string) => {
    if (!data) return;
    for (let l = data.locations.find((x) => x.id === locationId); l; l = data.locations.find((x) => x.id === l!.parentId)) {
      if (elements.some((e) => e.id === l.id)) { setPicked(l.id); if (!wide) window.scrollTo({ top: 0, behavior: "smooth" }); return; }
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
  const pads = wide ? { padTop: 96, padBottom: 120, padLeft: panelLeft ? 412 : 24, padRight: selected ? 412 : 24 } : { padTop: 92, padBottom: 56, padLeft: 0, padRight: 0 };
  const stageProps = { elements, selectedId, onSelect: select, ...pads };
  const today = <Today data={{ ...data, members }} alerts={alerts} onFocus={focus} onCollapse={wide ? () => setTodayOpen(false) : undefined} />;
  const source = real ? "Karte © swisstopo · Gebäude: BFS (GWR)" : "Schematisches Modell, keine amtliche Gebäudegeometrie";
  const openCount = data.orders.filter((o) => o.status !== "completed" && o.status !== "cancelled").length;

  return (
    <div className="relative lg:h-dvh lg:overflow-hidden">
      {/* Bühne */}
      <div className="relative h-[44dvh] min-h-[280px] max-h-[440px] overflow-hidden bg-sky lg:absolute lg:max-h-none lg:inset-0 lg:h-auto" style={real ? undefined : { background: paletteOf(look, mood.night).bg }}>
        {real
          ? <RealStage {...stageProps} center={site.point!} />
          : gl === false
            ? <SchematicStage {...stageProps} shapes={demoSchematic} bounds={demoSchematicBounds} />
            : gl && <ModelStage elements={elements} shapes={demoSchematic} decor={demoDecor} bounds={demoSchematicBounds} selectedId={selectedId} onSelect={select} mood={mood} tour={tour} rig={rig} look={look} padBottom={pads.padBottom} padTop={pads.padTop} padLeft={pads.padLeft} padRight={pads.padRight} />}
        {!real && gl && (
          <SceneControls mood={mood} override={override} setOverride={setOverride} tour={tour} setTour={setTour}
            onZoom={(f) => rig.current?.zoom(f)} onReset={() => { rig.current?.reset(); select(null); }}
            className="absolute" style={{ bottom: wide ? 24 : 32, right: wide ? 24 : 12 }} />
        )}

        {/* Kopf auf dem Areal */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[3500] flex items-start gap-3 p-3 lg:px-6 lg:py-4">
          <div className="pointer-events-auto min-w-0 rounded-full border border-line bg-surface/95 py-2 pl-4 pr-3 shadow-[0_6px_18px_rgb(22_27_25/0.12)] backdrop-blur">
            <Lockup org={site.name} demo={org.isDemo} compact />
          </div>
          <div className="pointer-events-auto ml-auto flex items-center gap-2">
            <WeatherPill weather={weather} place={site.point ? site.addresses[0]?.split(",").at(-1)?.trim() ?? site.name : DEMO_WEATHER_POINT.label} alert={alerts.length > 0} />
            <Profile />
          </div>
        </div>
        <p className="pointer-events-none absolute bottom-2 left-3 z-[3500] max-w-[60vw] text-[11px] leading-tight text-ground/70 lg:bottom-5 lg:left-6 lg:max-w-[300px]" style={{ color: mood.night && !real && gl ? "#F3F1E8" : undefined }}>{source}{weather ? ` · ${WEATHER_ATTRIBUTION}` : ""}</p>
      </div>

      {/* Heute: links über dem Areal (Desktop), darunter (mobil) */}
      {wide ? (todayOpen
        ? <div className="absolute bottom-24 left-6 top-20 z-[3400] w-[380px] overflow-auto overscroll-contain rounded-lg [scrollbar-width:thin] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)]">{today}</div>
        : (
          <button type="button" onClick={() => setTodayOpen(true)} aria-label="Heute ausklappen"
            className="absolute left-6 top-20 z-[3400] flex h-12 items-center gap-2 rounded-full border border-ground bg-surface pl-4 pr-3 text-[15px] font-semibold shadow-[0_6px_18px_rgb(22_27_25/0.15)] hover:bg-selected">
            Heute<span className="tnum rounded-full bg-ground px-2 text-[13px] text-growth">{openCount}</span>{alerts.length > 0 && <span className="h-2.5 w-2.5 rounded-full bg-signal ring-2 ring-ground" aria-label="Wetterhinweis" />}<Icon name="chevron-right" size={20} />
          </button>
        )
      ) : (
        <div className="relative z-10 -mt-4 rounded-t-[20px] bg-canvas px-3 pb-36 pt-3">{today}</div>
      )}

      {/* Inspector: rechts (Desktop) oder als Blatt von unten (mobil) */}
      {selected && (wide
        ? <Inspector el={selected} locations={data.locations} orders={data.orders} members={members} onClose={() => select(null)} className="absolute bottom-[172px] right-6 top-20 z-[3600] w-[380px]" />
        : (
          <div className="fixed inset-x-0 bottom-0 z-[4200] max-h-[78dvh] p-2 pb-[max(env(safe-area-inset-bottom),8px)]">
            <Inspector el={selected} locations={data.locations} orders={data.orders} members={members} onClose={() => select(null)} className="max-h-[calc(78dvh-16px)]" />
          </div>
        ))}
    </div>
  );
}

export default function HomePage() {
  return <Suspense fallback={<div className="grid h-dvh place-items-center"><Loading /></div>}><Areal /></Suspense>;
}
