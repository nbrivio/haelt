"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { SchematicShape } from "@a-real/data";
import type { ArealElement } from "@/lib/areal";
import type { Mood } from "@/lib/mood";
import { Pin } from "./pin";
import { paletteOf, type LookId, type Palette } from "@/lib/look";

type P = [number, number];
export interface Decor { trees: [number, number, number][]; paths: P[][]; court: P[]; lawns: P[][]; benches: [number, number, number][] }
export interface Rig { rotate(deg: number): void; zoom(f: number): void; reset(): void }

/** Farben kommen aus der Farbwelt (lib/look) und folgen Tag und Nacht. */
const PaletteCtx = createContext<Palette>(paletteOf("standard", false));
const usePalette = () => useContext(PaletteCtx);
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Prüft, ob WebGL verfügbar ist; sonst greift die Isometrie als Rückfall. */
export function hasWebGL(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { return false; }
}

/**
 * Areal als 3D-Architekturmodell: Fassaden, Fenster je Geschoss, Dächer, Bäume nach Jahreszeit,
 * Wetter und Tageszeit aus der echten Prognose. Schematisch, keine amtliche Gebäudegeometrie.
 */
export default function ModelStage({ elements, shapes, decor, bounds, selectedId, onSelect, mood, tour, rig, look = "standard", padBottom = 0, padTop = 0, padLeft = 0, padRight = 0 }: {
  elements: ArealElement[]; shapes: Record<string, SchematicShape>; decor: Decor; bounds: { w: number; d: number };
  selectedId: string | null; onSelect(id: string | null): void; mood: Mood; tour: boolean; rig: MutableRefObject<Rig | null>; look?: LookId;
  padBottom?: number; padTop?: number; padLeft?: number; padRight?: number;
}) {
  // Markierungen liegen als HTML über dem Canvas und folgen der Kamera pro Bild (ohne eigene React-Wurzeln je Pin).
  const pinEls = useRef(new Map<string, HTMLDivElement>());
  const C = paletteOf(look, mood.night);
  const anchors = useMemo(() => elements.filter((e) => shapes[e.id]).map((e) => {
    const sh = shapes[e.id]!;
    const cx = sh.poly.reduce((s, p) => s + p[0], 0) / sh.poly.length, cy = sh.poly.reduce((s, p) => s + p[1], 0) / sh.poly.length;
    return { el: e, x: cx - bounds.w / 2, y: sh.h + (sh.roof === "gable" ? 3.4 : 0.8), z: cy - bounds.d / 2 };
  }), [elements, shapes, bounds]);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ fov: 28, near: 1, far: 900, position: [0, 120, 160] }} onPointerMissed={() => onSelect(null)}
        gl={{ antialias: true }} style={{ position: "absolute", inset: 0 }} aria-label="3D-Modell des Areals">
        <PaletteCtx.Provider value={C}>
        <color attach="background" args={[C.bg]} />
        {mood.fog > 0 && <fog attach="fog" args={[C.bg, 140 + (1 - mood.fog) * 260, 330 + (1 - mood.fog) * 300]} />}
        <hemisphereLight args={[C.hemiSky, C.hemiGround, mood.night ? (C.ambient ?? mood.ambient) : mood.ambient]} />
        <directionalLight position={[-60, 110, 70]} intensity={mood.night ? (C.moon ?? mood.sun.intensity) : mood.sun.intensity} color={mood.sun.color} castShadow
          shadow-mapSize={[2048, 2048]} shadow-camera-left={-90} shadow-camera-right={90} shadow-camera-top={90} shadow-camera-bottom={-90} shadow-bias={-0.0004} />
        <Scene elements={elements} shapes={shapes} decor={decor} bounds={bounds} selectedId={selectedId} onSelect={onSelect} mood={mood} />
        {mood.precip !== "none" && <Precipitation kind={mood.precip} amount={mood.precipAmount} bounds={bounds} />}
        <CameraRig rigRef={rig} bounds={bounds} tour={tour} selected={selectedId ? shapes[selectedId] : undefined} pad={{ top: padTop, bottom: padBottom, left: padLeft, right: padRight }} />
        <PinProjector anchors={anchors} els={pinEls} />
        </PaletteCtx.Provider>
      </Canvas>
      <div className="pointer-events-none absolute inset-0 z-[3000] overflow-hidden">
        {anchors.map(({ el }) => (
          <div key={el.id} ref={(n) => { if (n) pinEls.current.set(el.id, n); else pinEls.current.delete(el.id); }}
            className="absolute left-0 top-0 will-change-transform" style={{ visibility: "hidden" }}>
            <div className="motion-safe:animate-[ar-fade_300ms_ease-out_900ms_both]">
              <Pin el={el} selected={selectedId === el.id} onSelect={() => onSelect(el.id)} stem={26} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Projiziert die Ankerpunkte der Markierungen in jedem Bild auf den Bildschirm und setzt die Position direkt im DOM. */
function PinProjector({ anchors, els }: { anchors: { el: ArealElement; x: number; y: number; z: number }[]; els: MutableRefObject<Map<string, HTMLDivElement>> }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const a of anchors) {
      const node = els.current.get(a.el.id);
      if (!node) continue;
      v.set(a.x, a.y, a.z).project(camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      node.style.visibility = visible ? "visible" : "hidden";
      node.style.transform = `translate3d(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px, 0)`;
    }
  });
  return null;
}

function useToWorld(bounds: { w: number; d: number }) {
  return useMemo(() => (([x, y]: P): [number, number] => [x - bounds.w / 2, y - bounds.d / 2]), [bounds]);
}

/** Fläche aus einem Grundriss, flach auf dem Boden. */
function Flat({ poly, y, color, toW, receive = true }: { poly: P[]; y: number; color: string; toW: (p: P) => [number, number]; receive?: boolean }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape(poly.map((p) => { const [x, z] = toW(p); return new THREE.Vector2(x, -z); }));
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [poly, toW]);
  return <mesh geometry={geo} position-y={y} receiveShadow={receive}><meshStandardMaterial color={color} roughness={0.95} /></mesh>;
}

function Scene({ elements, shapes, decor, bounds, selectedId, onSelect, mood }: {
  elements: ArealElement[]; shapes: Record<string, SchematicShape>; decor: Decor; bounds: { w: number; d: number };
  selectedId: string | null; onSelect(id: string | null): void; mood: Mood;
}) {
  const C = usePalette();
  const toW = useToWorld(bounds);
  const t0 = useRef<number | null>(null);
  const [grow, setGrow] = useState(reduced() ? 1 : 0);
  useFrame(({ clock }) => {
    if (grow >= 1) return;
    t0.current ??= clock.elapsedTime;
    setGrow(Math.min(1, (clock.elapsedTime - t0.current) / 1.4));
  });
  const snow = mood.snowCover;
  const placed = elements.filter((e) => shapes[e.id]);
  const plate: P[] = [[-4, -4], [bounds.w + 4, -4], [bounds.w + 4, bounds.d + 4], [-4, bounds.d + 4]];

  return (
    <group>
      {/* Sockel des Modells */}
      <mesh position={[0, -0.9, 0]} receiveShadow castShadow>
        <boxGeometry args={[bounds.w + 8, 1.8, bounds.d + 8]} />
        <meshStandardMaterial color={C.plateEdge} roughness={1} />
      </mesh>
      <Flat poly={plate} y={0.001} color={snow ? C.snow : C.plate} toW={toW} />
      {decor.lawns.map((l, i) => <Flat key={`l${i}`} poly={l} y={0.02} color={snow ? "#EEF2F2" : mood.season === "winter" ? C.lawnWinter : C.lawn} toW={toW} />)}
      {decor.paths.map((p, i) => <Flat key={`p${i}`} poly={p} y={0.03} color={snow ? "#E7EAEA" : C.path} toW={toW} />)}
      <Court poly={decor.court} toW={toW} snow={snow} />
      {decor.benches.map(([x, y, r], i) => { const [wx, wz] = toW([x, y]); return (
        <mesh key={`b${i}`} position={[wx, 0.35, wz]} rotation-y={(r * Math.PI) / 180} castShadow><boxGeometry args={[2.2, 0.7, 0.6]} /><meshStandardMaterial color={C.wood} /></mesh>
      ); })}
      <Trees trees={decor.trees} toW={toW} season={mood.season} snow={snow} />

      {placed.map((e, i) => {
        const sh = shapes[e.id]!;
        const k = Math.min(1, Math.max(0, grow * 1.6 - i * 0.12));
        const eased = 1 - Math.pow(1 - k, 3);
        if (sh.h === 0) return <Zone key={e.id} el={e} sh={sh} toW={toW} selected={selectedId === e.id} onSelect={onSelect} snow={snow} />;
        return <Building key={e.id} el={e} sh={sh} toW={toW} selected={selectedId === e.id} onSelect={onSelect} mood={mood} grow={Math.max(0.001, eased)} />;
      })}

    </group>
  );
}

function Court({ poly, toW, snow }: { poly: P[]; toW: (p: P) => [number, number]; snow: boolean }) {
  const C = usePalette();
  const [x0, z0] = toW(poly[0]!), [x1, z1] = toW(poly[2]!);
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const line = (lx: number, lz: number, lw: number, ld: number, key: string) => (
    <mesh key={key} position={[lx, 0.06, lz]} rotation-x={-Math.PI / 2}><planeGeometry args={[lw, ld]} /><meshStandardMaterial color="#FFFFFF" /></mesh>
  );
  return (
    <group>
      <mesh position={[cx, 0.04, cz]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[w, d]} /><meshStandardMaterial color={snow ? "#EEF2F4" : C.court} roughness={0.9} /></mesh>
      {line(cx, z0 + 1, w - 2, 0.15, "a")}{line(cx, z1 - 1, w - 2, 0.15, "b")}{line(x0 + 1, cz, 0.15, d - 2, "c")}{line(x1 - 1, cz, 0.15, d - 2, "d")}{line(cx, cz, 0.15, d - 2, "e")}
    </group>
  );
}

function Zone({ el, sh, toW, selected, onSelect, snow }: { el: ArealElement; sh: SchematicShape; toW: (p: P) => [number, number]; selected: boolean; onSelect(id: string): void; snow: boolean }) {
  const C = usePalette();
  const geo = useMemo(() => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(sh.poly.map((p) => { const [x, z] = toW(p); return new THREE.Vector2(x, -z); })));
    g.rotateX(-Math.PI / 2);
    return g;
  }, [sh, toW]);
  return (
    <mesh geometry={geo} position-y={0.05} receiveShadow onClick={(e) => { e.stopPropagation(); onSelect(el.id); }}
      onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
      <meshStandardMaterial color={selected ? C.growth : snow ? "#EDF0F0" : C.paved} roughness={0.95} />
    </mesh>
  );
}

/** Ein Gebäude: Baukörper, Fenster je Geschoss (nachts beleuchtet), Fassade, Dach, Auswahl. */
function Building({ el, sh, toW, selected, onSelect, mood, grow }: {
  el: ArealElement; sh: SchematicShape; toW: (p: P) => [number, number]; selected: boolean; onSelect(id: string): void; mood: Mood; grow: number;
}) {
  const C = usePalette();
  const facade = sh.facade ?? "plaster";
  const floors = sh.floors ?? Math.max(1, Math.round(sh.h / 3.4));
  const pts = useMemo(() => sh.poly.map(toW), [sh, toW]);
  const body = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: sh.h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [pts, sh.h]);

  // Fenster und Fassadenlatten als Instanzen entlang jeder Aussenwand
  const { windows, slats, rims } = useMemo(() => {
    const area = pts.reduce((s, [x1, z1], i) => { const [x2, z2] = pts[(i + 1) % pts.length]!; return s + (x1 * z2 - x2 * z1); }, 0);
    const out = area > 0 ? -1 : 1;
    const win: THREE.Matrix4[] = [], sl: THREE.Matrix4[] = [], rim: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    const fh = sh.h / floors;
    pts.forEach(([x1, z1], i) => {
      const [x2, z2] = pts[(i + 1) % pts.length]!;
      const L = Math.hypot(x2 - x1, z2 - z1), dx = (x2 - x1) / L, dz = (z2 - z1) / L;
      const nx = -dz * out, nz = dx * out;
      const rot = -Math.atan2(dz, dx);
      const place = (along: number, y: number, off: number, sx: number, sy: number, sz: number, list: THREE.Matrix4[]) => {
        o.position.set(x1 + dx * along + nx * off, y, z1 + dz * along + nz * off);
        o.rotation.set(0, rot, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); list.push(o.matrix.clone());
      };
      if (facade === "concrete") {
        const n = Math.floor((L - 2) / 3.2);
        for (let k = 0; k < n; k++) place(1 + 1.6 + k * 3.2, sh.h - 2.2, 0.08, 2.6, 2.2, 0.16, win);
        for (let k = 0; k < Math.floor((L - 2) / 6.4); k++) place(1 + 3.2 + k * 6.4, 1.4, 0.08, 1.8, 1.6, 0.16, win);
      } else {
        const n = Math.max(1, Math.floor((L - 2.4) / 3.1));
        const start = (L - (n - 1) * 3.1) / 2;
        for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) place(start + k * 3.1, f * fh + fh * 0.52, 0.07, 1.45, Math.min(1.7, fh * 0.5), 0.16, win);
        if (facade === "wood") for (let a = 0.45; a < L; a += 0.9) place(a, sh.h / 2, 0.05, 0.14, sh.h, 0.1, sl);
      }
      if (sh.roof !== "gable") place(L / 2, sh.h + 0.3, -0.18 * 1, L, 0.6, 0.36, rim);
    });
    return { windows: win, slats: sl, rims: rim };
  }, [pts, sh, floors, facade]);

  const gable = useMemo(() => {
    if (sh.roof !== "gable") return null;
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const w = maxX - minX + 1.2, d = maxZ - minZ + 1.2, along = w >= d;
    const span = along ? d : w, len = along ? w : d;
    const tri = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, Math.min(4, span * 0.22))]);
    const g = new THREE.ExtrudeGeometry(tri, { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    if (along) g.rotateY(Math.PI / 2);
    g.translate((minX + maxX) / 2, sh.h, (minZ + maxZ) / 2);
    return g;
  }, [pts, sh]);

  const wallColor = facade === "wood" ? C.wood : facade === "concrete" ? C.concrete : C.plaster;
  const roofColor = selected ? C.growth : mood.snowCover ? C.snow : sh.roof === "gable" ? C.roof : C.roofFlat;
  const handlers = {
    onClick: (e: { stopPropagation(): void }) => { e.stopPropagation(); onSelect(el.id); },
    onPointerOver: () => { document.body.style.cursor = "pointer"; },
    onPointerOut: () => { document.body.style.cursor = ""; },
  };

  return (
    <group scale={[1, grow, 1]}>
      {selected && <Flat poly={sh.poly.map(([x, y]) => [x, y] as P)} y={0.07} color={C.growth} toW={toW} />}
      <mesh geometry={body} castShadow receiveShadow {...handlers}>
        <meshStandardMaterial color={wallColor} roughness={0.85} />
      </mesh>
      {/* Dachfläche */}
      <Flat poly={sh.poly} y={sh.h + 0.02} color={roofColor} toW={toW} receive={false} />
      {gable && <mesh geometry={gable} castShadow {...handlers}><meshStandardMaterial color={roofColor} roughness={0.8} flatShading /></mesh>}
      <Instances matrices={rims} color={selected ? C.growth : mood.snowCover ? C.snow : C.rim} cast />
      <Instances matrices={slats} color={C.woodSlat} />
      <Instances matrices={windows} color={mood.windowsLit ? C.lit : C.glass} emissive={mood.windowsLit ? C.lit : undefined} />
    </group>
  );
}

function Instances({ matrices, color, emissive, cast }: { matrices: THREE.Matrix4[]; color: string; emissive?: string; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [matrices]);
  if (!matrices.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, matrices.length]} castShadow={cast} receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={color} roughness={0.4} emissive={emissive ?? "#000000"} emissiveIntensity={emissive ? 1.3 : 0} />
    </instancedMesh>
  );
}

function Trees({ trees, toW, season, snow }: { trees: [number, number, number][]; toW: (p: P) => [number, number]; season: Mood["season"]; snow: boolean }) {
  const C = usePalette();
  const palette = C.crowns[season];
  return (
    <group>
      {trees.map(([x, y, s], i) => {
        const [wx, wz] = toW([x, y]);
        const conifer = i % 4 === 0;
        const crown = conifer ? (snow ? "#DDE5E3" : C.conifer) : snow ? C.snow : palette[i % Math.max(1, palette.length)];
        return (
          <group key={i} position={[wx, 0, wz]} scale={s}>
            <mesh position-y={1.6} castShadow><cylinderGeometry args={[0.22, 0.3, 3.2, 6]} /><meshStandardMaterial color={C.trunk} /></mesh>
            {conifer ? (
              <mesh position-y={4.6} castShadow><coneGeometry args={[2.1, 5.2, 7]} /><meshStandardMaterial color={crown} flatShading roughness={0.9} /></mesh>
            ) : crown && (season !== "winter" || snow) ? (
              <mesh position-y={4.4} castShadow rotation-y={i}><icosahedronGeometry args={[season === "winter" ? 1.6 : 2.3, 0]} /><meshStandardMaterial color={crown} flatShading roughness={0.9} /></mesh>
            ) : (
              <group position-y={3}>
                {[0, 2.1, 4.2].map((r) => <mesh key={r} position={[Math.cos(r) * 0.6, 0.9, Math.sin(r) * 0.6]} rotation={[Math.sin(r) * 0.6, 0, Math.cos(r) * 0.6]}><cylinderGeometry args={[0.07, 0.11, 2, 5]} /><meshStandardMaterial color={C.trunk} /></mesh>)}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** Regen oder Schnee über dem Modell; Menge aus der Prognose. */
function Precipitation({ kind, amount, bounds }: { kind: "rain" | "snow"; amount: number; bounds: { w: number; d: number } }) {
  const n = Math.round((kind === "snow" ? 1400 : 1800) * amount);
  const ref = useRef<THREE.Points>(null);
  const { positions, speed } = useMemo(() => {
    const p = new Float32Array(n * 3), v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      p[i * 3] = (Math.random() - 0.5) * (bounds.w + 20); p[i * 3 + 1] = Math.random() * 45; p[i * 3 + 2] = (Math.random() - 0.5) * (bounds.d + 20);
      v[i] = (kind === "snow" ? 2.2 : 26) * (0.7 + Math.random() * 0.6);
    }
    return { positions: p, speed: v };
  }, [n, kind, bounds]);
  useFrame(({ clock }, dt) => {
    const g = ref.current?.geometry;
    if (!g || reduced()) return;
    const a = g.attributes.position!.array as Float32Array;
    const t = clock.elapsedTime;
    for (let i = 0; i < n; i++) {
      a[i * 3 + 1]! -= speed[i]! * Math.min(dt, 0.05);
      if (kind === "snow") a[i * 3]! += Math.sin(t + i) * 0.01;
      if (a[i * 3 + 1]! < 0) a[i * 3 + 1] = 45;
    }
    g.attributes.position!.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color={kind === "snow" ? "#FFFFFF" : "#9FB3C2"} size={kind === "snow" ? 0.45 : 0.18} transparent opacity={kind === "snow" ? 0.95 : 0.7} depthWrite={false} />
    </points>
  );
}

/** Kamera: Einflug, Kamerafahrt, sanftes Zentrieren auf die Auswahl, Drehen und Zoomen per Knopf. */
function CameraRig({ rigRef, bounds, tour, selected, pad }: { rigRef: MutableRefObject<Rig | null>; bounds: { w: number; d: number }; tour: boolean; selected?: SchematicShape; pad: { top: number; bottom: number; left: number; right: number } }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const size = useThree((st) => st.size);
  const get = useThree((st) => st.get);
  const camera = get().camera;
  // Freie Fläche zwischen den Panels: Modell dort zentrieren, nicht in der Bildschirmmitte
  // Abstand nur aus der Fenstergrösse, damit Ein- und Ausklappen der Panels die Kamera nicht zurücksetzt
  const usable = size.width >= 1024 ? size.width - 460 : size.width;
  const R = Math.max(bounds.w, bounds.d) * 1.75 * Math.max(1, Math.pow(980 / Math.max(320, usable), 0.5));
  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera;
    cam.setViewOffset(size.width, size.height, (pad.right - pad.left) / 2, (pad.bottom - pad.top) / 2, size.width, size.height);
    cam.updateProjectionMatrix();
  }, [get, size, pad.left, pad.right, pad.top, pad.bottom]);
  const home = useMemo(() => new THREE.Vector3(-R * 0.55, R * 0.62, R * 0.72), [R]);
  const goal = useRef({ target: new THREE.Vector3(0, 0, 0), pos: home.clone(), active: true });

  const intro = useRef(false);
  useEffect(() => {
    // Einflug nur beim ersten Öffnen; danach bleibt die Kamera, wo die Person sie hingedreht hat.
    if (!intro.current) {
      intro.current = true;
      camera.position.copy(home.clone().multiplyScalar(reduced() ? 1 : 1.9)).setY(home.y * (reduced() ? 1 : 2.2));
    }
    goal.current = { target: goal.current.target.clone(), pos: goal.current.target.clone().add(home), active: true };
  }, [camera, home]);

  useEffect(() => {
    if (!selected) return;
    const cx = selected.poly.reduce((s, p) => s + p[0], 0) / selected.poly.length - bounds.w / 2;
    const cz = selected.poly.reduce((s, p) => s + p[1], 0) / selected.poly.length - bounds.d / 2;
    const c = controls.current;
    if (!c) return;
    const off = camera.position.clone().sub(c.target);
    const target = new THREE.Vector3(cx * 0.6, selected.h * 0.3, cz * 0.6);
    goal.current = { target, pos: target.clone().add(off), active: true };
  }, [selected, bounds, camera]);

  useEffect(() => {
    rigRef.current = {
      rotate: (deg) => {
        const c = controls.current; if (!c) return;
        const off = camera.position.clone().sub(c.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180);
        goal.current = { target: c.target.clone(), pos: c.target.clone().add(off), active: true };
      },
      zoom: (f) => {
        const c = controls.current; if (!c) return;
        const off = camera.position.clone().sub(c.target).multiplyScalar(1 / f);
        const len = THREE.MathUtils.clamp(off.length(), R * 0.35, R * 1.8);
        goal.current = { target: c.target.clone(), pos: c.target.clone().add(off.setLength(len)), active: true };
      },
      reset: () => { goal.current = { target: new THREE.Vector3(0, 0, 0), pos: home.clone(), active: true }; },
    };
    return () => { rigRef.current = null; };
  }, [rigRef, camera, home, R]);

  useFrame((_, dt) => {
    const c = controls.current;
    const g = goal.current;
    if (!c || !g.active) return;
    const k = reduced() ? 1 : 1 - Math.pow(0.0025, dt);
    c.target.lerp(g.target, k);
    camera.position.lerp(g.pos, k);
    if (camera.position.distanceTo(g.pos) < 0.05 && c.target.distanceTo(g.target) < 0.05) g.active = false;
    c.update();
  });

  return (
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} enablePan={false}
      minPolarAngle={0.35} maxPolarAngle={1.22} minDistance={R * 0.3} maxDistance={R * 1.9}
      autoRotate={tour && !reduced()} autoRotateSpeed={0.45}
      onStart={() => { goal.current.active = false; }} />
  );
}
