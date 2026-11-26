"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { demoDecor, demoSchematic, demoSchematicBounds } from "@a-real/data";
import type { Location } from "@a-real/domain";
import type { ArealElement } from "@/lib/areal";
import { moodOf } from "@/lib/mood";
import { paletteOf } from "@/lib/look";
import { usePersisted } from "@/lib/persist";
import { useIsDark } from "@/lib/theme";
import { Lageplan } from "@/components/lageplan";
import { cx, Icon, Segmented } from "@/components/ui";
import { hasWebGL, type Rig } from "./model-stage";

const ModelStage = dynamic(() => import("./model-stage"), { ssr: false, loading: () => <Busy /> });
const RealStage = dynamic(() => import("./real-stage"), { ssr: false, loading: () => <Busy /> });
const Busy = () => <div className="absolute inset-0 grid place-items-center text-[14px] text-muted" aria-busy="true">Ansicht lädt …</div>;

/**
 * Das Areal als Ort (ADR 0014): der Lageplan ist Standard und sofort da. «3D» bzw. «Karte» ist eine bewusst gewählte
 * Ansicht, lädt erst dann und zeichnet nur bei Bedienung.
 */
export function ArealView({ site, elements, selectedId, onSelect }: { site: Location; elements: ArealElement[]; selectedId: string | null; onSelect(id: string | null): void }) {
  const real = !!site.point && elements.some((e) => e.location.point);
  const [view, setView] = usePersisted<"plan" | "raum">("areal.ansicht", "plan");
  const [gl, setGl] = useState(true);
  const [pulse, setPulse] = useState(0);
  const rig = useRef<Rig | null>(null);
  const dark = useIsDark();
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setGl(hasWebGL()); }, []);
  const mood = useMemo(() => moodOf(null, new Date(), { night: dark, sky: "partly" }), [dark]);
  const spatial = view === "raum" && gl;
  // Die Ansicht ist kleiner als eine Bühne: Modell nach dem Laden näher holen.
  useEffect(() => {
    if (!spatial || real) return;
    const t = window.setTimeout(() => { rig.current?.zoom(1.7); setPulse((n) => n + 1); }, 700);
    return () => window.clearTimeout(t);
  }, [spatial, real]);
  const shapes = real ? undefined : demoSchematic;
  const act = (fn: () => void) => { fn(); setPulse((n) => n + 1); };
  const b = "grid h-11 w-11 place-items-center text-ink transition-colors duration-[120ms] hover:bg-selected";
  return (
    <section aria-label="Lage" className="mb-8">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented label="Ansicht" value={spatial ? "raum" : "plan"} onChange={setView} options={[["plan", "Plan"], ["raum", real ? "Karte" : "3D"]] as const} />
        <p className="text-[13px] text-muted">{real ? "Gebäude: BFS (GWR). Flächen im Plan sind schematisch." : "Schematisch, keine amtliche Gebäudegeometrie."}{!gl && " 3D ist auf diesem Gerät nicht verfügbar."}</p>
      </div>
      {spatial ? (
        <div className="relative h-[52dvh] min-h-[300px] overflow-hidden rounded-lg border border-line" style={real ? undefined : { background: paletteOf("standard", mood.night).bg }}>
          {real
            ? <RealStage elements={elements} center={site.point!} selectedId={selectedId} onSelect={onSelect} padTop={24} padBottom={24} />
            : <ModelStage elements={elements} shapes={demoSchematic} decor={demoDecor} bounds={demoSchematicBounds} selectedId={selectedId} onSelect={onSelect} mood={mood} tour={false} rig={rig} pulse={pulse} padTop={24} padBottom={24} />}
          {!real && (
            <div className="absolute bottom-3 right-3 z-[3000] flex flex-col overflow-hidden rounded-md border border-line bg-surface" onPointerDown={(e) => e.stopPropagation()}>
              <button type="button" className={b} aria-label="Hineinzoomen" onClick={() => act(() => rig.current?.zoom(1.25))}><Icon name="plus" size={20} /></button>
              <button type="button" className={cx(b, "border-t border-line")} aria-label="Herauszoomen" onClick={() => act(() => rig.current?.zoom(0.8))}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d="M5 12H19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
              <button type="button" className={cx(b, "border-t border-line")} aria-label="Ganzes Areal zeigen" onClick={() => act(() => { rig.current?.reset(); onSelect(null); })}><Icon name="areal" size={20} /></button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-canvas p-3 md:p-6">
          <Lageplan elements={elements} shapes={shapes} bounds={real ? undefined : demoSchematicBounds} selectedId={selectedId} onSelect={(id) => onSelect(id === selectedId ? null : id)} className="mx-auto max-h-[46dvh] max-w-3xl" />
        </div>
      )}
    </section>
  );
}
