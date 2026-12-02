"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { planDir, shapeBox, type SchematicPlan, type SchematicShape, type Sky, type SunPosition } from "@a-real/data";
import type { ArealElement } from "@/lib/areal";
import { cx } from "@/components/ui";

/**
 * Bühne auf «Start» (ADR 0028): das Areal als Punktbild in 3D, das man drehen, kippen und antippen kann.
 * Licht und Schatten folgen dem echten Sonnenstand, Regen und Schnee fallen, wenn es draussen regnet oder schneit.
 * Weit entfernte Gebäude stehen nach einem Planbruch mit echter Distanz (composePlan).
 * Canvas 2D ohne Zusatzbibliothek; Codes als echte Knöpfe darüber, damit Tastatur und Vorlesen funktionieren.
 */

type V3 = [number, number, number];
/** 0 Fassade, 1 Dach, 2 Fenster, 3 Baum, 4 Boden, 5 Platz, 6 Markierung, 7 Rasen, 8 Strasse */
type Tone = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
interface Pt { p: V3; n: V3; tone: Tone; g: number; el: number; ctx: boolean }
interface Body { x0: number; y0: number; x1: number; y1: number; top: number }

export interface StageSky { sky: Sky; temp: number; isDay: boolean; windKmh: number; snowDepthCm?: number; cloud?: number }

const STEP = 0.95;
/** Blick von der Strassenseite, leicht über Eck. */
const YAW = 1.15;
const PITCH = 0.55;
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const norm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

function plane(out: Pt[], el: number, ctx: boolean, o: V3, u: V3, ul: number, v: V3, vl: number, n: V3, tone: Tone, step = STEP, keep?: (a: number, b: number) => Tone | null) {
  for (let a = step / 2; a < ul; a += step) {
    for (let b = step / 2; b < vl; b += step) {
      const t = keep ? keep(a, b) : tone;
      if (t === null) continue;
      out.push({ p: [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b], n, tone: t, g: 1, el, ctx });
    }
  }
}

function building(out: Pt[], bodies: Body[], s: SchematicShape, el: number) {
  const { x0: x, y0: y, x1, y1 } = shapeBox(s);
  const w = x1 - x, d = y1 - y, ctx = !!s.context;
  const h = s.h, floors = s.floors ?? Math.max(1, Math.round(h / 3.4));
  const gable = s.roof === "gable";
  const eave = gable ? h * 0.72 : h;
  const fh = eave / floors;
  bodies.push({ x0: x, y0: y, x1, y1, top: gable ? (eave + h) / 2 : h });
  const facade = (along: number, len: number, z: number, seed: number): Tone => {
    const inFloor = (z % fh) / fh;
    const band = inFloor > 0.38 && inFloor < 0.72 && along > 1.2 && along < len - 1.2 && (along % 3.2) < 2.1;
    if (!band || ctx) return 0;
    return hash(Math.floor(along / 3.2) + seed, Math.floor(z / fh)) > 0.55 ? 2 : 0;
  };
  plane(out, el, ctx, [x, y + d, 0], [1, 0, 0], w, [0, 0, 1], eave, [0, 1, 0], 0, STEP, (a, b) => facade(a, w, b, 1));
  plane(out, el, ctx, [x + w, y, 0], [0, 1, 0], d, [0, 0, 1], eave, [1, 0, 0], 0, STEP, (a, b) => facade(a, d, b, 7));
  plane(out, el, ctx, [x, y, 0], [1, 0, 0], w, [0, 0, 1], eave, [0, -1, 0], 0, STEP, (a, b) => facade(a, w, b, 13));
  plane(out, el, ctx, [x, y, 0], [0, 1, 0], d, [0, 0, 1], eave, [-1, 0, 0], 0, STEP, (a, b) => facade(a, d, b, 19));
  if (!gable) { plane(out, el, ctx, [x, y, h], [1, 0, 0], w, [0, 1, 0], d, [0, 0, 1], 1); return; }
  const r = h - eave;
  const gableFill = (along: "x" | "y", at: number, half: number, mid: number, nrm: V3) => {
    for (let b = STEP / 2; b < r; b += STEP) {
      const hh = half * (1 - b / r);
      for (let a = -hh; a < hh; a += STEP) out.push({ p: along === "x" ? [at, mid + a, eave + b] : [mid + a, at, eave + b], n: nrm, tone: 0, g: 1, el, ctx });
    }
  };
  if (w >= d) {
    const hd = d / 2, len = Math.hypot(hd, r);
    plane(out, el, ctx, [x, y, eave], [1, 0, 0], w, [0, hd / len, r / len], len, norm([0, -r, hd]), 1);
    plane(out, el, ctx, [x, y + d, eave], [1, 0, 0], w, [0, -hd / len, r / len], len, norm([0, r, hd]), 1);
    gableFill("x", x, hd, y + hd, [-1, 0, 0]); gableFill("x", x + w, hd, y + hd, [1, 0, 0]);
  } else {
    const hw = w / 2, len = Math.hypot(hw, r);
    plane(out, el, ctx, [x, y, eave], [0, 1, 0], d, [hw / len, 0, r / len], len, norm([-r, 0, hw]), 1);
    plane(out, el, ctx, [x + w, y, eave], [0, 1, 0], d, [-hw / len, 0, r / len], len, norm([r, 0, hw]), 1);
    gableFill("y", y, hw, x + hw, [0, -1, 0]); gableFill("y", y + d, hw, x + hw, [0, 1, 0]);
  }
}

/** Fläche ohne Höhe, nach Art gemustert: Platz dicht, Hartplatz mit Linien, Rasen locker, Parkplatz mit Feldern. */
function surface(out: Pt[], s: SchematicShape, el: number) {
  const { x0, y0, x1, y1 } = shapeBox(s);
  const w = x1 - x0, d = y1 - y0, ctx = !!s.context;
  const kind = s.surface ?? "plaza";
  const push = (x: number, y: number, tone: Tone) => out.push({ p: [x, y, 0.02], n: [0, 0, 1], tone, g: 1, el, ctx });
  const step = kind === "lawn" || kind === "yard" ? 1.25 : kind === "road" ? 1.1 : 0.85;
  for (let a = step / 2; a < w; a += step) {
    for (let b = step / 2; b < d; b += step) {
      const x = x0 + a, y = y0 + b;
      if (kind === "lawn" || kind === "yard") { if (hash(x, y) > 0.35) push(x + (hash(y, x) - 0.5) * 0.6, y + (hash(x + 1, y) - 0.5) * 0.6, 7); continue; }
      if (kind === "court") {
        // Spielfeld: Aussenlinie, Mittellinie, Mittelkreis, Körbe
        const edge = a < 1.2 || a > w - 1.2 || b < 1.2 || b > d - 1.2;
        const mid = Math.abs(b - d / 2) < 0.5;
        const circle = Math.abs(Math.hypot(a - w / 2, b - d / 2) - Math.min(w, d) * 0.18) < 0.5;
        const key = (Math.abs(b - 3.5) < 0.5 || Math.abs(b - (d - 3.5)) < 0.5) && Math.abs(a - w / 2) < 3;
        push(x, y, edge || mid || circle || key ? 6 : 5);
        continue;
      }
      if (kind === "parking") { push(x, y, (a % 2.6) < 0.45 && b > 1 ? 6 : 8); continue; }
      if (kind === "road") { push(x, y, Math.abs(b - d / 2) < 0.4 && (a % 5) < 2.5 ? 6 : 8); continue; }
      if (kind === "sand") { push(x + (hash(x, y) - 0.5) * 0.4, y + (hash(y, x) - 0.5) * 0.4, 5); continue; }
      push(x, y, 5);
    }
  }
}

function buildScene(plan: SchematicPlan, ids: string[]) {
  const pts: Pt[] = [];
  const bodies: Body[] = [];
  const shapes = Object.entries(plan.shapes);
  const idx = (k: string, s: SchematicShape) => (s.context ? -1 : ids.indexOf(s.of ?? k));
  for (const [k, s] of shapes) if (s.h > 0) building(pts, bodies, s, idx(k, s));
  for (const [k, s] of shapes) if (s.h === 0) surface(pts, s, idx(k, s));
  const flat = shapes.filter(([, s]) => s.h === 0).map(([, s]) => shapeBox(s));
  const solid = shapes.filter(([, s]) => s.h > 0).map(([, s]) => shapeBox(s));
  const inB = (x: number, y: number, b: { x0: number; y0: number; x1: number; y1: number }) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  for (let gx = 0.8; gx < plan.w; gx += 1.6) {
    for (let gy = 0.8; gy < plan.d; gy += 1.6) {
      if (solid.some((b) => inB(gx, gy, b)) || flat.some((b) => inB(gx, gy, b))) continue;
      pts.push({ p: [gx, gy, 0], n: [0, 0, 1], tone: 4, g: 1, el: -1, ctx: true });
    }
  }
  for (const path of plan.decor.paths) {
    const xs = path.map((p) => p[0]), ys = path.map((p) => p[1]);
    for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x += 1) for (let y = Math.min(...ys) + 0.5; y < Math.max(...ys); y += 1) {
      if (!solid.some((b) => inB(x, y, b))) pts.push({ p: [x, y, 0.01], n: [0, 0, 1], tone: 5, g: 0.8, el: -1, ctx: true });
    }
  }
  for (const [tx, ty, k] of plan.decor.trees) {
    const R = 2.6 * k, cz = 4.2 * k;
    for (let z = 0.4; z < cz - R * 0.6; z += 0.7) pts.push({ p: [tx, ty, z], n: [0, 0, 1], tone: 0, g: 1, el: -1, ctx: true });
    const n = Math.round(90 * k * k);
    for (let i = 0; i < n; i++) {
      const u = hash(tx * 3 + i, ty) * 2 - 1, phi = hash(i, tx + ty) * Math.PI * 2;
      const nn: V3 = [Math.sqrt(1 - u * u) * Math.cos(phi), Math.sqrt(1 - u * u) * Math.sin(phi), u];
      pts.push({ p: [tx + nn[0] * R, ty + nn[1] * R, cz + nn[2] * R * 0.85], n: nn, tone: 3, g: 1, el: -1, ctx: true });
    }
    bodies.push({ x0: tx - R * 0.7, y0: ty - R * 0.7, x1: tx + R * 0.7, y1: ty + R * 0.7, top: cz + R * 0.5 });
  }
  // Plan (y nach unten) → Welt (y nach oben, rechtshändig), damit das Bild nicht gespiegelt ist
  const cx = plan.w / 2, cy = plan.d / 2;
  const centered = pts.map((q) => ({ ...q, p: [q.p[0] - cx, cy - q.p[1], q.p[2]] as V3, n: [q.n[0], -q.n[1], q.n[2]] as V3, g: q.g * (0.78 + 0.44 * hash(q.p[0] * 1.7 + q.p[2], q.p[1] * 1.3 - q.p[2])) }));
  const cb = bodies.map((b) => ({ x0: b.x0 - cx, x1: b.x1 - cx, y0: cy - b.y1, y1: cy - b.y0, top: b.top }));
  // Anker für die Codes: Mitte oben auf dem grössten Teil des Orts
  const anchors = ids.map((id) => {
    const parts = shapes.filter(([k, s]) => !s.context && (s.of ?? k) === id).map(([, s]) => s);
    if (!parts.length) return null;
    const main = parts.reduce((a, s) => { const A = shapeBox(a), B = shapeBox(s); return (B.x1 - B.x0) * (B.y1 - B.y0) * (s.h + 1) > (A.x1 - A.x0) * (A.y1 - A.y0) * (a.h + 1) ? s : a; });
    const b = shapeBox(main);
    return { p: [(b.x0 + b.x1) / 2 - cx, cy - (b.y0 + b.y1) / 2, main.h] as V3, zone: main.h === 0 };
  });
  return { pts: centered, bodies: cb, anchors, maxH: Math.max(4, ...shapes.map(([, s]) => s.h)) };
}

/** Licht: Sonne in Planachsen, Bedeckung, Tag/Nacht. */
function lightOf(sun: SunPosition | null, sky: StageSky | null, north: number) {
  const alt = sun?.altitude ?? 38;
  const dir = planDir(sun?.azimuth ?? 200, north);
  const ca = Math.cos((Math.max(alt, 2) * Math.PI) / 180), sa = Math.sin((Math.max(alt, 2) * Math.PI) / 180);
  const vec: V3 = norm([dir[0] * ca, -dir[1] * ca, sa]);
  const day = Math.min(1, Math.max(0, (alt + 6) / 12)); // Dämmerung zwischen −6° und +6°
  const s = sky?.sky;
  const cloud = sky?.cloud != null ? sky.cloud / 100 : s === "cloudy" || s === "fog" ? 0.9 : s === "rain" || s === "snow" || s === "drizzle" || s === "showers" || s === "thunder" ? 0.85 : s === "partly" ? 0.45 : 0.1;
  const snow = (sky?.snowDepthCm ?? 0) >= 1 || (s === "snow" && (sky?.temp ?? 5) <= 1);
  const frost = !snow && (sky?.temp ?? 5) <= 0;
  return { vec, day, direct: alt > 0 ? (1 - 0.8 * cloud) : 0, cloud, snow, frost, fog: s === "fog" };
}

function shadowed(p: V3, n: V3, s: V3, bodies: Body[]): boolean {
  const ox = p[0] + n[0] * 0.08, oy = p[1] + n[1] * 0.08, oz = p[2] + n[2] * 0.08;
  for (const b of bodies) {
    // Slab-Test gegen den Quader
    let t0 = 0.05, t1 = 400;
    for (const [o, d, lo, hi] of [[ox, s[0], b.x0, b.x1], [oy, s[1], b.y0, b.y1], [oz, s[2], 0, b.top]] as const) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { t0 = 1; t1 = 0; break; } continue; }
      let a = (lo - o) / d, c = (hi - o) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      if (t0 > t1) break;
    }
    if (t0 <= t1) return true;
  }
  return false;
}

type RGB = [number, number, number];
/** Farbreihen pro Ton: [dunkel, hell]. Nur die Grünfamilie; Schnee hellt Dach und Boden auf. */
const BASE: Record<Tone, [RGB, RGB]> = {
  0: [[16, 62, 55], [125, 232, 195]],
  1: [[22, 74, 64], [207, 242, 90]],
  2: [[160, 190, 70], [236, 255, 150]],
  3: [[22, 70, 58], [150, 214, 120]],
  4: [[18, 56, 50], [84, 146, 133]],
  5: [[20, 60, 54], [120, 184, 168]],
  6: [[40, 90, 78], [201, 214, 180]],
  7: [[20, 66, 52], [120, 196, 128]],
  8: [[14, 44, 40], [70, 112, 104]],
};
const SNOW: RGB = [236, 246, 232];
const STEPS = 24;
const palette = new Map<string, string[]>();
function pal(key: string, a: RGB, b: RGB): string[] {
  let p = palette.get(key);
  if (!p) {
    p = Array.from({ length: STEPS + 1 }, (_, i) => { const m = i / STEPS; return `rgb(${a[0] + (b[0] - a[0]) * m | 0},${a[1] + (b[1] - a[1]) * m | 0},${a[2] + (b[2] - a[2]) * m | 0})`; });
    palette.set(key, p);
  }
  return p;
}

interface Particle { x: number; y: number; z: number; s: number }

export function Buehne({ plan, elements, selectedId, onSelect, sky, sun, schematic, className }: {
  plan: SchematicPlan; elements: ArealElement[]; selectedId: string | null; onSelect(id: string | null): void;
  sky: StageSky | null; sun: SunPosition | null; schematic?: boolean; className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const chips = useRef<(HTMLButtonElement | null)[]>([]);
  const ids = useMemo(() => elements.map((e) => e.id), [elements]);
  const scene = useMemo(() => buildScene(plan, ids), [plan, ids]);
  const light = useMemo(() => lightOf(sun, sky, plan.north), [sun, sky, plan.north]);
  // Zustand, den die Zeichenschleife liest, ohne neu aufgebaut zu werden
  const live = useRef({ selected: -1, status: elements.map((e) => e.status), still: false });
  const selIdx = selectedId ? ids.indexOf(selectedId) : -1;
  useEffect(() => { live.current.selected = selIdx; live.current.status = elements.map((e) => e.status); }, [selIdx, elements]);
  const [drag, setDrag] = useState(false);
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  const focusRef = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    const canvas = ref.current, box = wrap.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !box) return;
    const { pts, bodies, anchors, maxH } = scene;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    live.current.still = still;
    const N = pts.length;
    // Licht pro Punkt einmal rechnen (Sonne und Schatten), nicht pro Bild
    const lum = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const q = pts[i]!;
      if (q.tone === 2) { lum[i] = light.day < 0.5 ? 1 : 0.85; continue; }
      const dot = Math.max(0, q.n[0] * light.vec[0] + q.n[1] * light.vec[1] + q.n[2] * light.vec[2]);
      const sh = light.direct > 0 && dot > 0 && shadowed(q.p, q.n, light.vec, bodies) ? 0.22 : 1;
      const skyLight = 0.16 + 0.16 * Math.max(0, q.n[2]);
      // Boden: auch tiefe Wintersonne hellt deutlich auf, damit Schatten lesbar werden
      const sunTerm = q.n[2] > 0.9 && q.p[2] < 0.1 ? (dot > 0 ? 0.5 + 0.5 * dot : 0) : dot;
      const v = (skyLight + 0.7 * sunTerm * light.direct * sh + 0.14 * light.cloud * Math.max(0, q.n[2])) * (0.25 + 0.75 * light.day);
      const lift = light.snow && (q.tone === 1 || q.tone === 4 || q.tone === 5 || q.tone === 7 || (q.tone === 3 && q.n[2] > 0.3)) ? 0.55 * (0.4 + 0.6 * light.day) : 0;
      lum[i] = Math.min(1, lift + v * (q.ctx && q.el === -1 && q.tone !== 4 && q.tone !== 3 && q.tone !== 5 && q.tone !== 8 && q.tone !== 6 ? 0.7 : 1));
    }
    // Fenster nachts häufiger hell
    const snowy = (q: Pt) => light.snow && (q.tone === 1 || q.tone === 4 || q.tone === 7 || q.tone === 5 || q.tone === 3 && q.n[2] > 0.3);
    const order = new Int32Array(N);
    const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N), size = new Float32Array(N);
    const col: string[] = new Array(N);
    const bbox = new Float32Array(elements.length * 5);
    let W = 0, H = 0, dpr = 1, raf = 0, visible = true;
    // Hochformat (Handy): Längsachse eher senkrecht, damit das Areal die Fläche füllt
    const yaw0 = canvas.clientWidth < 640 ? 0.35 : YAW;
    const cam = { yaw: yaw0, pitch: PITCH, zoom: 1, tx: 0, ty: 0, tyaw: yaw0, tpitch: PITCH, tzoom: 1, ttx: 0, tty: 0 };
    let idleUntil = 0, last = performance.now(), flash = 0, nextFlash = 6;
    const t0 = last;
    const R = Math.hypot(plan.w, plan.d) / 2;
    // Niederschlag
    const s = sky?.sky;
    const kind: "rain" | "snow" | null = s === "snow" ? "snow" : s === "rain" || s === "showers" || s === "drizzle" || s === "thunder" ? "rain" : null;
    const count = kind === "snow" ? 320 : s === "drizzle" ? 110 : s === "thunder" ? 300 : kind ? 220 : 0;
    const parts: Particle[] = Array.from({ length: count }, (_, i) => ({ x: (hash(i, 1) - 0.5) * plan.w, y: (hash(1, i) - 0.5) * plan.d, z: hash(i, i + 3) * 42, s: 0.6 + hash(i + 7, 2) * 0.8 }));
    const wind = Math.min(1, (sky?.windKmh ?? 0) / 40);

    // Massstab einmal aus der Startansicht: alle Ecken und Dachhöhen sollen ins Bild passen (Drehen pumpt nicht)
    const fit = (W: number, H: number, dist: number) => {
      const cy = Math.cos(yaw0), syw = Math.sin(yaw0), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
      let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
      for (const [x, y] of [[-plan.w / 2, -plan.d / 2], [plan.w / 2, -plan.d / 2], [plan.w / 2, plan.d / 2], [-plan.w / 2, plan.d / 2]] as const) {
        for (const z of [0, maxH]) {
          const rx = x * cy - y * syw, ry = x * syw + y * cy, d = dist + ry * cp - z * sp;
          const px = (rx / d) * dist, py = (-(ry * sp + z * cp) / d) * dist;
          x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
        }
      }
      const F = Math.min((0.94 * W) / (x1 - x0), (0.86 * H) / (y1 - y0)) * dist;
      return { F, ox: -((x0 + x1) / 2) * (F / dist), oy: -((y0 + y1) / 2) * (F / dist) };
    };
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t = (now - t0) / 1000;
      // Kamera gleitet zum Ziel; im Leerlauf kreist sie langsam
      if (!still && now > idleUntil && !dragging) cam.tyaw += dt * 0.02;
      const ease = still ? 1 : 1 - Math.pow(0.001, dt);
      cam.yaw += (cam.tyaw - cam.yaw) * ease; cam.pitch += (cam.tpitch - cam.pitch) * ease; cam.zoom += (cam.tzoom - cam.zoom) * ease;
      cam.tx += (cam.ttx - cam.tx) * ease; cam.ty += (cam.tty - cam.ty) * ease;
      const cy = Math.cos(cam.yaw), syw = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const view: V3 = [syw * cp, cy * cp, -sp];
      const dist = R * 2.4;
      const fv = fit(W, H, dist);
      const focal = fv.F * cam.zoom;
      const midY = H / 2 + fv.oy * cam.zoom, midX = W / 2 + fv.ox * cam.zoom;
      const proj = (x: number, y: number, z: number): [number, number, number] => {
        x -= cam.tx; y -= cam.ty;
        const rx = x * cy - y * syw, ry = x * syw + y * cy;
        const depth = dist + ry * cp - z * sp, k = focal / depth;
        return [midX + rx * k, midY - (ry * sp + z * cp) * k, depth];
      };
      const { selected, status } = live.current;
      bbox.fill(0);
      for (let e = 0; e < elements.length; e++) { bbox[e * 5] = 1e9; bbox[e * 5 + 1] = 1e9; bbox[e * 5 + 2] = -1e9; bbox[e * 5 + 3] = -1e9; }
      let n = 0;
      for (let i = 0; i < N; i++) {
        const q = pts[i]!;
        if (q.n[0] * view[0] + q.n[1] * view[1] + q.n[2] * view[2] > 0.12) continue;
        const [px, py, depth] = proj(q.p[0], q.p[1], q.p[2]);
        if (px < -20 || px > W + 20 || py < -20 || py > H + 20) continue;
        const k = focal / depth;
        sx[i] = px; sy[i] = py; sz[i] = depth;
        const fogK = light.fog ? 90 : 170;
        const fog = Math.min(1, Math.max(light.fog ? 0.15 : 0.35, 1.25 - (depth - dist + R * 0.5) / fogK));
        let key: string = String(q.tone), a = BASE[q.tone][0], b = BASE[q.tone][1];
        if (q.el >= 0) {
          const st = status[q.el];
          if (q.el === selected) { key += "s"; b = q.tone === 0 || q.tone === 5 || q.tone === 7 ? [207, 242, 90] : b; a = [34, 92, 70]; }
          else if (st && st.open === 0 && q.tone !== 2) { key += "q"; b = [b[0] * 0.72, b[1] * 0.72, b[2] * 0.72]; }
        }
        if (snowy(q)) { key += "w"; b = SNOW; }
        else if (light.frost && (q.tone === 4 || q.tone === 7)) { key += "f"; b = [176, 214, 200]; }
        const lm = q.el >= 0 && q.el === selected ? Math.max(lum[i]!, 0.62) : lum[i]!;
        col[i] = pal(key, a, b)[Math.round(Math.min(1, lm * fog) * STEPS)]!;
        const base = q.tone === 4 || q.tone === 8 ? 0.24 : q.tone >= 5 ? 0.22 : 0.16 + 0.3 * lum[i]!;
        size[i] = Math.max(0.45, k * STEP * q.g * base);
        order[n++] = i;
        if (q.el >= 0 && !q.ctx) {
          const o = q.el * 5;
          if (px < bbox[o]!) bbox[o] = px; if (py < bbox[o + 1]!) bbox[o + 1] = py;
          if (px > bbox[o + 2]!) bbox[o + 2] = px; if (py > bbox[o + 3]!) bbox[o + 3] = py;
          bbox[o + 4] = depth;
        }
      }
      const idxs = order.subarray(0, n).sort((a, b) => sz[b]! - sz[a]!);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      let curr = "";
      for (let j = 0; j < idxs.length; j++) {
        const i = idxs[j]!;
        const c = col[i]!, r = size[i]!;
        if (c !== curr) { ctx.fillStyle = c; curr = c; }
        if (r < 1.1) ctx.fillRect(sx[i]! - r, sy[i]! - r, r * 2, r * 2);
        else { ctx.beginPath(); ctx.arc(sx[i]!, sy[i]!, r, 0, Math.PI * 2); ctx.fill(); }
      }
      // Niederschlag
      if (count) {
        for (const p of parts) {
          if (!still) {
            p.z -= dt * (kind === "snow" ? 1.1 * p.s : 14 * p.s);
            if (kind === "snow") { p.x += Math.sin(t * 0.8 + p.s * 9) * dt * 0.6 + wind * dt * 1.5; p.y += Math.cos(t * 0.6 + p.s * 5) * dt * 0.4; }
            else p.x += wind * dt * 4;
            if (p.z < 0) { p.z += 42; p.x = (Math.random() - 0.5) * plan.w; p.y = (Math.random() - 0.5) * plan.d; }
          }
          const [ax, ay, dpt] = proj(p.x + cam.tx, p.y + cam.ty, p.z);
          if (ax < 0 || ax > W || ay < 0 || ay > H) continue;
          const k = focal / dpt;
          if (kind === "snow") {
            ctx.fillStyle = `rgba(236,246,232,${(0.35 + 0.4 * p.s).toFixed(2)})`;
            ctx.beginPath(); ctx.arc(ax, ay, Math.max(1, k * 0.16 * p.s), 0, Math.PI * 2); ctx.fill();
          } else {
            const [bx, by] = proj(p.x + cam.tx - wind * 0.4, p.y + cam.ty, p.z + 1.4 * p.s);
            ctx.strokeStyle = `rgba(125,232,195,${0.22 + 0.2 * p.s})`; ctx.lineWidth = Math.max(0.6, k * 0.05);
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          }
        }
        if (s === "thunder" && !still) {
          if (t > nextFlash) { flash = 0.16; nextFlash = t + 7 + Math.random() * 9; }
          if (flash > 0) { ctx.fillStyle = `rgba(207,242,90,${flash * 0.45})`; ctx.fillRect(0, 0, W, H); flash -= dt; }
        }
      }
      overlay(ctx, W, H, proj, focal / dist, plan, cam.yaw, schematic);
      // Codes über den Orten, Führungslinie bis zum Dach
      ctx.lineWidth = 1;
      for (let e = 0; e < elements.length; e++) {
        const a = anchors[e], el = chips.current[e];
        if (!el) continue;
        if (!a) { el.style.visibility = "hidden"; continue; }
        const [x0, y0] = proj(a.p[0], a.p[1], a.p[2]);
        const lift = a.zone ? 0 : 6;
        const [x1, y1] = proj(a.p[0], a.p[1], a.p[2] + lift);
        if (lift) { ctx.strokeStyle = e === selected ? "#CFF25A" : "rgba(125,232,195,0.4)"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
        el.style.visibility = x1 < -40 || x1 > W + 40 || y1 < -20 || y1 > H + 20 ? "hidden" : "visible";
        el.style.transform = `translate(${x1.toFixed(1)}px, ${y1.toFixed(1)}px) translate(-50%, -100%)`;
      }
    };

    let dragging = false;
    const loop = (now: number) => {
      raf = 0;
      render(now);
      if (visible && (!still || Math.abs(cam.tyaw - cam.yaw) > 1e-3)) raf = requestAnimationFrame(loop);
    };
    const wake = () => { if (!raf && visible) raf = requestAnimationFrame(loop); };

    // Bedienung: ziehen dreht und kippt, Rad und zwei Finger zoomen, Tipp wählt
    const ptrs = new Map<number, { x: number; y: number }>();
    let downAt: { x: number; y: number; t: number } | null = null, pinch = 0, moved = false;
    const touch = () => { idleUntil = performance.now() + 12000; wake(); };
    const onDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button")) return;
      box.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; moved = false; }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y); }
      touch();
    };
    const onMove = (e: PointerEvent) => {
      const prev = ptrs.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) { moved = true; if (!dragging) { dragging = true; setDrag(true); } }
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (pinch) cam.tzoom = Math.min(2.8, Math.max(0.75, cam.tzoom * (d / pinch)));
        pinch = d;
      } else if (moved) {
        cam.tyaw -= dx * 0.008;
        cam.tpitch = Math.min(1.12, Math.max(0.3, cam.tpitch + dy * 0.004));
        if (still) { cam.yaw = cam.tyaw; cam.pitch = cam.tpitch; }
      }
      touch();
    };
    const onUp = (e: PointerEvent) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = 0;
      if (!ptrs.size) {
        if (!moved && downAt) pick(e.clientX, e.clientY);
        dragging = false; setDrag(false); downAt = null;
      }
      touch();
    };
    const pick = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      const x = cx - r.left, y = cy - r.top;
      let best = -1, bestScore = Infinity;
      for (let e = 0; e < elements.length; e++) {
        const o = e * 5;
        if (bbox[o + 2]! < bbox[o]!) continue;
        if (x < bbox[o]! - 4 || x > bbox[o + 2]! + 4 || y < bbox[o + 1]! - 4 || y > bbox[o + 3]! + 4) continue;
        // Gebäude vor Flächen, dann das kleinere (vorne liegende) Ziel
        const area = (bbox[o + 2]! - bbox[o]!) * (bbox[o + 3]! - bbox[o + 1]!);
        const score = (elements[e]!.type === "zone" ? 1e7 : 0) + area;
        if (score < bestScore) { bestScore = score; best = e; }
      }
      onSelectRef.current(best >= 0 ? elements[best]!.id : null);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cam.tzoom = Math.min(2.8, Math.max(0.75, cam.tzoom * Math.exp(-e.deltaY * 0.0015)));
      if (still) cam.zoom = cam.tzoom;
      touch();
    };
    const onDbl = () => { cam.tzoom = 1; cam.tpitch = PITCH; cam.ttx = 0; cam.tty = 0; touch(); };
    box.addEventListener("pointerdown", onDown);
    box.addEventListener("pointermove", onMove);
    box.addEventListener("pointerup", onUp);
    box.addEventListener("pointercancel", onUp);
    box.addEventListener("wheel", onWheel, { passive: false });
    box.addEventListener("dblclick", onDbl);
    // Auswahl: Kamera fährt hin
    focusRef.current = (i: number) => {
      const a = i >= 0 ? anchors[i] : null;
      cam.ttx = a ? a.p[0] * 0.75 : 0; cam.tty = a ? a.p[1] * 0.75 : 0; cam.tzoom = a ? Math.max(cam.tzoom, 1.45) : 1;
      if (still) { cam.tx = cam.ttx; cam.ty = cam.tty; cam.zoom = cam.tzoom; }
      touch();
    };

    resize();
    render(performance.now());
    const ro = new ResizeObserver(() => { resize(); render(performance.now()); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([en]) => { visible = !!en?.isIntersecting; wake(); });
    io.observe(canvas);
    const onVis = () => { if (document.visibilityState === "visible") wake(); };
    document.addEventListener("visibilitychange", onVis);
    wake();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", onVis);
      box.removeEventListener("pointerdown", onDown); box.removeEventListener("pointermove", onMove); box.removeEventListener("pointerup", onUp);
      box.removeEventListener("pointercancel", onUp); box.removeEventListener("wheel", onWheel); box.removeEventListener("dblclick", onDbl);
    };
    // elements nur über live.current; die Szene hängt an ids
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, light, plan, schematic, sky]);

  useEffect(() => { focusRef.current(selIdx); }, [selIdx, scene]);

  return (
    <div ref={wrap} className={cx("relative touch-none select-none overflow-hidden", drag ? "cursor-grabbing" : "cursor-grab", className)}
      onKeyDown={(e) => { if (e.key === "Escape") onSelect(null); }}>
      <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-0" role="group" aria-label="Orte im Areal">
        {elements.map((el, i) => {
          const sel = el.id === selectedId;
          const hot = el.status.critical > 0, late = el.status.overdue > 0;
          return (
            <button key={el.id} ref={(n) => { chips.current[i] = n; }} type="button" aria-pressed={sel}
              aria-label={`${el.name}, ${el.code}: ${el.status.open ? `${el.status.open} offen${late ? `, ${el.status.overdue} überfällig` : ""}` : "nichts offen"}`}
              onClick={() => onSelect(sel ? null : el.id)}
              style={{ visibility: "hidden" }}
              className={cx("pointer-events-auto absolute left-0 top-0", el.type === "zone" ? "z-0" : "z-10", el.type === "zone" && !el.status.open && !sel && "max-sm:!hidden", "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border font-mono leading-none outline-none transition-colors duration-[120ms] focus-visible:ring-2 focus-visible:ring-lime",
                el.type === "zone" ? "h-6 px-1.5 text-[11px]" : "h-7 px-2 text-[12px]",
                sel ? "border-lime bg-lime text-[#0A2724]" : el.type === "zone" && !el.status.open ? "border-transparent bg-stage/70 text-stage-dim hover:text-stage-text" : "border-[rgba(125,232,195,0.35)] bg-stage/90 text-[#A4C6BC] hover:border-mint hover:text-stage-text")}>
              {el.code}
              {el.status.open > 0 && (
                <span className={cx("tnum font-body font-semibold", sel ? "text-[#0A2724]" : hot ? "text-hazard" : late ? "text-late" : "text-stage-text")}>
                  {hot && !sel && <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-hazard align-middle" aria-hidden />}{el.status.open}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const INK = "rgba(164,198,188,0.95)", LINE = "rgba(125,232,195,0.75)", SOFT = "rgba(125,232,195,0.35)";

/** Planzeichen: Nordpfeil (dreht mit), Massstab, Planbrüche mit echter Distanz. */
function overlay(ctx: CanvasRenderingContext2D, W: number, H: number, proj: (x: number, y: number, z: number) => [number, number, number], k0: number, plan: SchematicPlan, yaw: number, schematic?: boolean) {
  ctx.lineWidth = 1;
  ctx.font = "500 11px 'Red Hat Mono Variable', ui-monospace, monospace";
  ctx.textBaseline = "middle";
  const cx = plan.w / 2, cy = plan.d / 2;
  for (const br of plan.breaks) {
    const ax = br.a[0] - cx, ay = cy - br.a[1], bx = br.b[0] - cx, by = cy - br.b[1];
    const len = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / len, ny = (bx - ax) / len;
    ctx.strokeStyle = LINE;
    for (const off of [-1.1, 1.1]) {
      // Bruchlinie mit Zacke in der Mitte
      const pts: [number, number][] = [[ax, ay], [ax + (bx - ax) * 0.44, ay + (by - ay) * 0.44], [ax + (bx - ax) * 0.48 + nx * 1.4, ay + (by - ay) * 0.48 + ny * 1.4], [ax + (bx - ax) * 0.52 - nx * 1.4, ay + (by - ay) * 0.52 - ny * 1.4], [ax + (bx - ax) * 0.56, ay + (by - ay) * 0.56], [bx, by]];
      ctx.beginPath();
      pts.forEach(([x, y], i) => { const [px, py] = proj(x + nx * off, y + ny * off, 0); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.stroke();
    }
    const [mx, my] = proj((ax + bx) / 2, (ay + by) / 2, 0);
    const label = `${br.meters} m`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(10,39,36,0.92)"; ctx.fillRect(mx - tw / 2 - 6, my - 9, tw + 12, 18);
    ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.fillText(label, mx, my + 0.5); ctx.textAlign = "left";
  }
  const pad = Math.max(18, Math.min(30, W * 0.045));
  const nx = W - pad - 14, ny = pad + 16;
  const [dx, dy] = planDir(0, plan.north);
  const o = proj(0, 0, 0), n = proj(dx * 10, -dy * 10, 0);
  ctx.save(); ctx.translate(nx, ny); ctx.rotate(Math.atan2(n[1] - o[1], n[0] - o[0]) + Math.PI / 2);
  ctx.strokeStyle = LINE; ctx.fillStyle = LINE;
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(0, -13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(-5, 3); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(5, 3); ctx.lineTo(0, 0); ctx.closePath(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.fillText("N", nx, ny + 25); ctx.textAlign = "left";
  void yaw;
  const step = k0 * 10 > 60 ? 10 : 20, m = step * k0, sx = pad, sy = H - pad;
  ctx.strokeStyle = LINE; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 2 * m, sy);
  for (const i of [0, 1, 2]) { ctx.moveTo(sx + i * m, sy - 4); ctx.lineTo(sx + i * m, sy + 4); }
  ctx.stroke();
  ctx.fillStyle = LINE; ctx.fillRect(sx, sy - 1.5, m, 3);
  ctx.fillStyle = INK; ctx.fillText("0", sx - 3, sy - 12); ctx.fillText(`${2 * step} m`, sx + 2 * m - 8, sy - 12);
  if (schematic) { ctx.fillStyle = SOFT; ctx.fillText("schematisch", sx + 2 * m + 26, sy + 1); }
  ctx.fillStyle = INK;
}
