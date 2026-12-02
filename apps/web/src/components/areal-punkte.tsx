"use client";
import { useEffect, useRef } from "react";
import { demoDecor, demoSchematic, demoSchematicBounds, type SchematicShape } from "@a-real/data";

/**
 * Das Areal als Punktbild in 3D: Baukörper, Dächer, Fenster, Bäume und Wege bestehen aus Punkten,
 * deren Grösse dem Licht folgt (Halbton). Die Kamera kreist langsam; bei «Bewegung reduzieren» steht das Bild.
 * Schematisches Demo-Areal nach Luftbild (keine amtliche Geometrie), gezeichnet in Canvas 2D ohne Zusatzbibliothek.
 */

type V3 = [number, number, number];
type Tone = 0 | 1 | 2 | 3 | 4; // Fassade, Dach, Fenster, Baum, Boden/Weg
interface Pt { p: V3; n: V3; tone: Tone; g: number }

/** Farben der Töne: [dunkel, hell] als RGB, dazwischen nach Licht gemischt. */
const TONES: Record<Tone, [V3, V3]> = {
  0: [[16, 62, 55], [125, 232, 195]],   // Fassade: Tiefgrün → Mint
  1: [[22, 74, 64], [207, 242, 90]],    // Dach: → Lime
  2: [[160, 190, 70], [236, 255, 150]], // Fenster: leuchtet
  3: [[22, 70, 58], [150, 214, 120]],   // Baum
  4: [[18, 56, 50], [84, 146, 133]],    // Boden
};

const STEP = 0.95; // Punktabstand in Metern
const SUN: V3 = norm([-0.35, 0.75, 0.7]); // Sonne von Südwesten

function norm(v: V3): V3 { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

/** Rechteck aus Punkten: Ursprung o, Richtungen u und v (Länge in Metern), Normale n. */
function plane(out: Pt[], o: V3, u: V3, ul: number, v: V3, vl: number, n: V3, tone: Tone, step = STEP, keep?: (a: number, b: number) => Tone | null) {
  for (let a = step / 2; a < ul; a += step) {
    for (let b = step / 2; b < vl; b += step) {
      const t = keep ? keep(a, b) : tone;
      if (t === null) continue;
      out.push({ p: [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b], n, tone: t, g: 1 });
    }
  }
}

/** Halbe Zufallszahl, aber fest pro Ort: das Bild sieht bei jedem Laden gleich aus. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

function building(out: Pt[], s: SchematicShape) {
  const xs = s.poly.map((p) => p[0]), ys = s.poly.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, d = Math.max(...ys) - y;
  const h = s.h, floors = s.floors ?? Math.max(1, Math.round(h / 3.4));
  const gable = s.roof === "gable";
  const eave = gable ? h * 0.72 : h;
  const fh = eave / floors;
  // Fensterbänder: pro Stockwerk ein Streifen, nicht ganz bis zu den Ecken; ein Teil der Fenster ist hell.
  const facade = (along: number, len: number, z: number, seed: number): Tone => {
    const inFloor = (z % fh) / fh;
    const band = inFloor > 0.38 && inFloor < 0.72 && along > 1.2 && along < len - 1.2 && (along % 3.2) < 2.1;
    if (!band) return 0;
    return hash(Math.floor(along / 3.2) + seed, Math.floor(z / fh)) > 0.55 ? 2 : 0;
  };
  // Vier Wände
  plane(out, [x, y + d, 0], [1, 0, 0], w, [0, 0, 1], eave, [0, 1, 0], 0, STEP, (a, b) => facade(a, w, b, 1));
  plane(out, [x + w, y, 0], [0, 1, 0], d, [0, 0, 1], eave, [1, 0, 0], 0, STEP, (a, b) => facade(a, d, b, 7));
  plane(out, [x, y, 0], [1, 0, 0], w, [0, 0, 1], eave, [0, -1, 0], 0, STEP, (a, b) => facade(a, w, b, 13));
  plane(out, [x, y, 0], [0, 1, 0], d, [0, 0, 1], eave, [-1, 0, 0], 0, STEP, (a, b) => facade(a, d, b, 19));
  if (!gable) {
    plane(out, [x, y, h], [1, 0, 0], w, [0, 1, 0], d, [0, 0, 1], 1);
    return;
  }
  // Satteldach entlang der längeren Seite, mit Giebelflächen
  const r = h - eave;
  if (w >= d) {
    const hd = d / 2, len = Math.hypot(hd, r);
    plane(out, [x, y, eave], [1, 0, 0], w, [0, hd / len, r / len], len, norm([0, -r, hd]), 1);
    plane(out, [x, y + d, eave], [1, 0, 0], w, [0, -hd / len, r / len], len, norm([0, r, hd]), 1);
    for (const gx of [x, x + w]) {
      for (let b = STEP / 2; b < r; b += STEP) {
        const half = hd * (1 - b / r);
        for (let a = -half; a < half; a += STEP) out.push({ p: [gx, y + hd + a, eave + b], n: [gx === x ? -1 : 1, 0, 0], tone: 0, g: 1 });
      }
    }
  } else {
    const hw = w / 2, len = Math.hypot(hw, r);
    plane(out, [x, y, eave], [0, 1, 0], d, [hw / len, 0, r / len], len, norm([-r, 0, hw]), 1);
    plane(out, [x + w, y, eave], [0, 1, 0], d, [-hw / len, 0, r / len], len, norm([r, 0, hw]), 1);
    for (const gy of [y, y + d]) {
      for (let b = STEP / 2; b < r; b += STEP) {
        const half = hw * (1 - b / r);
        for (let a = -half; a < half; a += STEP) out.push({ p: [x + hw + a, gy, eave + b], n: [0, gy === y ? -1 : 1, 0], tone: 0, g: 1 });
      }
    }
  }
}

function inRect(px: number, py: number, poly: [number, number][]) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  return px >= Math.min(...xs) && px <= Math.max(...xs) && py >= Math.min(...ys) && py <= Math.max(...ys);
}

function scene(): Pt[] {
  const out: Pt[] = [];
  const shapes = Object.values(demoSchematic);
  for (const s of shapes) if (s.h > 0) building(out, s);
  // Boden: lockeres Raster; Wege, Platz und Aussenzone dichter. Unter den Gebäuden nichts.
  const { w, d } = demoSchematicBounds;
  const dense = [...demoDecor.paths, ...shapes.filter((s) => s.h === 0 && !s.context).map((s) => s.poly)];
  for (let gx = 0.8; gx < w; gx += 1.6) {
    for (let gy = 0.8; gy < d; gy += 1.6) {
      if (shapes.some((s) => s.h > 0 && inRect(gx, gy, s.poly))) continue;
      out.push({ p: [gx, gy, 0], n: [0, 0, 1], tone: 4, g: 1 });
      if (dense.some((poly) => inRect(gx, gy, poly))) out.push({ p: [gx + 0.8, gy + 0.8, 0], n: [0, 0, 1], tone: 4, g: 1 });
    }
  }
  // Bäume: Stamm und Krone als Punktwolke
  for (const [tx, ty, k] of demoDecor.trees) {
    const R = 2.6 * k, cz = 4.2 * k;
    for (let z = 0.4; z < cz - R * 0.6; z += 0.7) out.push({ p: [tx, ty, z], n: [0, 0, 1], tone: 0, g: 1 });
    const n = Math.round(90 * k * k);
    for (let i = 0; i < n; i++) {
      const u = hash(tx * 3 + i, ty) * 2 - 1, phi = hash(i, tx + ty) * Math.PI * 2;
      const nn: V3 = [Math.sqrt(1 - u * u) * Math.cos(phi), Math.sqrt(1 - u * u) * Math.sin(phi), u];
      out.push({ p: [tx + nn[0] * R, ty + nn[1] * R, cz + nn[2] * R * 0.85], n: nn, tone: 3, g: 1 });
    }
  }
  // Mittelpunkt auf den Ursprung
  // Körnung: jeder Punkt etwas grösser oder kleiner, fest pro Ort (wie ein Raster im Druck).
  return out.map((q) => ({ ...q, p: [q.p[0] - w / 2, q.p[1] - d / 2, q.p[2]] as V3, g: 0.78 + 0.44 * hash(q.p[0] * 1.7 + q.p[2], q.p[1] * 1.3 - q.p[2]) }));
}

const INK = "rgba(164,198,188,0.95)", LINE = "rgba(125,232,195,0.75)", SOFT = "rgba(125,232,195,0.35)";
const tops = (() => {
  const { w, d } = demoSchematicBounds;
  return Object.entries(demoSchematic).filter(([, s]) => s.h > 0 && !s.context && !s.of).map(([id, s]) => {
    const xs = s.poly.map((p) => p[0]), ys = s.poly.map((p) => p[1]);
    return { code: id.toUpperCase(), p: [(Math.min(...xs) + Math.max(...xs)) / 2 - w / 2, (Math.min(...ys) + Math.max(...ys)) / 2 - d / 2, s.h] as V3 };
  });
})();

/** Planzeichen über dem Punktbild: Gebäudecodes mit Führungslinie, Nordpfeil (dreht mit), Massstab. */
function overlay(ctx: CanvasRenderingContext2D, W: number, H: number, pr: (p: V3) => [number, number], k0: number) {
  ctx.lineWidth = 1;
  ctx.font = "500 11px 'Red Hat Mono Variable', ui-monospace, monospace";
  ctx.textBaseline = "middle";
  for (const t of tops) {
    const a = pr(t.p), b = pr([t.p[0], t.p[1], t.p[2] + 7]);
    ctx.strokeStyle = SOFT; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    const tw = ctx.measureText(t.code).width;
    ctx.fillStyle = "rgba(10,39,36,0.92)"; ctx.fillRect(b[0] - tw / 2 - 6, b[1] - 9, tw + 12, 18);
    ctx.strokeStyle = SOFT; ctx.strokeRect(b[0] - tw / 2 - 5.5, b[1] - 8.5, tw + 11, 17);
    ctx.fillStyle = INK; ctx.fillText(t.code, b[0] - tw / 2, b[1] + 0.5);
  }
  const pad = Math.max(20, Math.min(32, W * 0.045));
  const nx = W - pad - 14, ny = pad + 18;
  const o = pr([0, 0, 0]), n = pr([0, -10, 0]);
  ctx.save(); ctx.translate(nx, ny); ctx.rotate(Math.atan2(n[1] - o[1], n[0] - o[0]) + Math.PI / 2);
  ctx.strokeStyle = LINE; ctx.fillStyle = LINE;
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(0, -13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(-5, 3); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(5, 3); ctx.lineTo(0, 0); ctx.closePath(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.fillText("N", nx, ny + 25); ctx.textAlign = "left";
  const m = 10 * k0, sx = pad, sy = pad + 26;
  ctx.strokeStyle = LINE; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 2 * m, sy);
  for (const i of [0, 1, 2]) { ctx.moveTo(sx + i * m, sy - 4); ctx.lineTo(sx + i * m, sy + 4); }
  ctx.stroke();
  ctx.fillStyle = LINE; ctx.fillRect(sx, sy - 1.5, m, 3);
  ctx.fillStyle = INK; ctx.fillText("0", sx - 3, sy - 12); ctx.fillText("10", sx + m - 6, sy - 12); ctx.fillText("20 m", sx + 2 * m - 6, sy - 12);
}

export function ArealPunkte({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const pts = scene();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const order = new Int32Array(pts.length);
    const sx = new Float32Array(pts.length), sy = new Float32Array(pts.length), sz = new Float32Array(pts.length);
    const size = new Float32Array(pts.length), col = new Array<string>(pts.length);
    let raf = 0, visible = true, W = 0, H = 0, dpr = 1;
    const t0 = performance.now();

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    };

    const render = (now: number) => {
      const t = (now - t0) / 1000;
      const yaw = 3.74 + (still ? 0 : Math.sin(t * 0.07) * 0.55 + t * 0.012);
      const pitch = 0.58; // Blick von oben, etwa 33°
      const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      // Blickrichtung der Kamera in Weltkoordinaten (für Rückseiten)
      const view: V3 = [syw * cp, cy * cp, -sp];
      const dist = 150, focal = Math.min(W * 1.3, H * 1.9);
      const lift = 6;
      let n = 0;
      for (let i = 0; i < pts.length; i++) {
        const q = pts[i]!;
        const facing = q.n[0] * view[0] + q.n[1] * view[1] + q.n[2] * view[2];
        if (facing > 0.12) continue; // Rückseite
        const [x, y, z0] = q.p;
        const z = z0 - lift;
        // um die Hochachse drehen, dann kippen
        const rx = x * cy - y * syw;
        const ry = x * syw + y * cy;
        const ey = ry * cp - z * sp;
        const ez = ry * sp + z * cp;
        const depth = dist + ey;
        const k = focal / depth;
        sx[i] = W / 2 + rx * k;
        sy[i] = H * (W > H ? 0.54 : 0.47) - ez * k;
        sz[i] = depth;
        const light = Math.max(0, q.n[0] * SUN[0] + q.n[1] * SUN[1] + q.n[2] * SUN[2]);
        const lum = q.tone === 2 ? 1 : 0.18 + 0.82 * light;
        const fog = Math.min(1, Math.max(0.35, 1.25 - (depth - dist + 40) / 160));
        const [a, b] = TONES[q.tone];
        const m = lum * fog;
        col[i] = `rgb(${a[0] + (b[0] - a[0]) * m | 0},${a[1] + (b[1] - a[1]) * m | 0},${a[2] + (b[2] - a[2]) * m | 0})`;
        // Halbton: helle Punkte grösser
        size[i] = Math.max(0.5, k * STEP * q.g * (q.tone === 4 ? 0.24 : 0.16 + 0.3 * lum));
        order[n++] = i;
      }
      const idx = order.subarray(0, n).sort((a, b) => sz[b]! - sz[a]!);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (let j = 0; j < idx.length; j++) {
        const i = idx[j]!;
        ctx.fillStyle = col[i]!;
        ctx.beginPath();
        ctx.arc(sx[i]!, sy[i]!, size[i]!, 0, Math.PI * 2);
        ctx.fill();
      }
      overlay(ctx, W, H, (p: V3) => {
        const z = p[2] - lift, rx = p[0] * cy - p[1] * syw, ry = p[0] * syw + p[1] * cy;
        const depth = dist + ry * cp - z * sp, k = focal / depth;
        return [W / 2 + rx * k, H * (W > H ? 0.54 : 0.47) - (ry * sp + z * cp) * k];
      }, focal / dist);
    };
    // Schleife nur, solange das Bild zu sehen ist; ein Bild wird immer gezeichnet.
    const loop = (now: number) => {
      raf = 0;
      render(now);
      if (!still && visible) raf = requestAnimationFrame(loop);
    };
    const wake = () => { if (!raf && !still && visible) raf = requestAnimationFrame(loop); };

    resize();
    render(performance.now());
    // Neue Grösse leert die Zeichenfläche: sofort neu zeichnen.
    const ro = new ResizeObserver(() => { resize(); render(performance.now()); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; wake(); });
    io.observe(canvas);
    const onVis = () => { if (document.visibilityState === "visible") wake(); };
    document.addEventListener("visibilitychange", onVis);
    wake();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
