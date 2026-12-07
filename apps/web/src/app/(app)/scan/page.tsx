"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { locationCode, locationPath } from "@/lib/format";
import { readRecent, RECENT_ASSETS } from "@/lib/recent";
import { Button, Icon, inputCls, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";

interface Detector { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

/**
 * Ein Etikett enthält entweder die Scan-Adresse (…/scan?c=TOKEN) oder nur Token bzw. Inventarnummer.
 * Der QR an der Tür enthält die Melde-Adresse (…/melden?t=TOKEN): im Team führt er zum Ort (ADR 0038).
 */
function extractCode(raw: string): string {
  try { const q = new URL(raw).searchParams; return q.get("c") ?? q.get("t") ?? raw; } catch { return raw; }
}

/**
 * Liest QR-Codes aus dem Kamerabild. Wo der Browser einen eigenen Leser hat (Chrome, Android), wird er genutzt;
 * sonst (Safari auf iPhone und iPad) dekodiert jsQR die Bilder selbst. So funktioniert Scannen auf allen Geräten.
 */
async function makeReader(): Promise<(v: HTMLVideoElement) => Promise<string | null>> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (Native) {
    const d = new Native({ formats: ["qr_code"] });
    return async (v) => (await d.detect(v))[0]?.rawValue ?? null;
  }
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (v) => {
    if (!ctx || !v.videoWidth) return null;
    const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

function Scan() {
  const { repo, me } = useApp();
  const router = useRouter();
  const preset = useSearchParams().get("c");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [manual, setManual] = useState("");
  const [state, setState] = useState<"idle" | "starting" | "scanning" | "denied" | "nocamera">("idle");
  const [miss, setMiss] = useState<string | null>(null);
  const [recentIds] = useState(() => (typeof window === "undefined" ? [] : readRecent(RECENT_ASSETS)));
  const data = useData(async (r) => ({ assets: await r.assets(), locations: await r.locations() }));
  const recent = recentIds.map((id) => data?.assets.find((a) => a.id === id)).filter((a) => !!a).slice(0, 4);

  const resolve = useCallback(async (raw: string) => {
    const code = extractCode(raw.trim());
    if (!code) return false;
    const asset = await repo.assetByToken(code);
    if (asset) { navigator.vibrate?.(40); router.replace(`/inventar/objekt?id=${asset.id}`); return true; }
    const place = (await repo.locations()).find((l) => l.reportToken === code && !l.archivedAt);
    if (place) { navigator.vibrate?.(40); router.replace(`/scan/ort?id=${place.id}`); return true; }
    setMiss(code);
    return false;
  }, [repo, router]);

  useEffect(() => {
    if (!preset) return;
    let alive = true;
    const code = extractCode(preset.trim());
    repo.assetByToken(code).then(async (asset) => {
      if (!alive) return;
      if (asset) { router.replace(`/inventar/objekt?id=${asset.id}`); return; }
      const place = (await repo.locations()).find((l) => l.reportToken === code && !l.archivedAt);
      if (!alive) return;
      if (place) router.replace(`/scan/ort?id=${place.id}`); else setMiss(code);
    });
    return () => { alive = false; };
  }, [preset, repo, router]);
  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setState("nocamera"); return; }
    setState("starting"); setMiss(null);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    } catch { setState("denied"); return; }
    const read = await makeReader();
    setState("scanning");
    const v = video.current!;
    v.srcObject = stream.current;
    await v.play();
    let last = "";
    const loop = async () => {
      if (!stream.current) return;
      try {
        const raw = await read(v);
        // Denselben unbekannten Code nicht in Schleife melden
        if (raw && raw !== last) { last = raw; if (await resolve(raw)) { stop(); return; } }
      } catch { /* Bild noch nicht bereit */ }
      setTimeout(loop, 250);
    };
    void loop();
  };

  return (
    <div className="max-w-xl">
      <PageHeader title="Scannen" eyebrow="Etikett am Objekt, QR an der Tür oder Inventar-ID" />
      {miss && (
        <Notice tone="warning">
          Zu «{miss}» gibt es auf diesem Gerät weder Objekt noch Ort.{" "}
          {can(me.role, "asset.create") && <Link href="/inventar/neu" className="font-semibold underline underline-offset-4">Neues Objekt erfassen</Link>}
        </Notice>
      )}
      {state === "denied" && <Notice tone="warning">Kamera nicht freigegeben. Zugriff im Browser erlauben oder Inventar-ID eingeben.</Notice>}
      {state === "nocamera" && <Notice>Keine Kamera verfügbar. Inventar-ID eingeben, sie steht auf dem Etikett.</Notice>}

      <div className="relative mb-6 overflow-hidden rounded-lg bg-stage">
        <video ref={video} muted playsInline className={state === "scanning" ? "aspect-[3/4] w-full object-cover sm:aspect-[4/3]" : "hidden"} />
        {state === "scanning" ? (
          <>
            <span className="ar-in pointer-events-none absolute inset-x-[16%] top-1/2 aspect-square -translate-y-1/2 overflow-hidden rounded-lg border-[3px] border-lime shadow-[0_0_0_200vmax_rgb(22_27_25/0.45)] [container-type:size]" aria-hidden>
              {/* Suchlinie: zeigt, dass gelesen wird */}
              <span className="ar-scan absolute inset-x-3 top-3 h-[2px] rounded-full bg-lime [--ar-scan:calc(100cqh-24px)]" />
            </span>
            <p role="status" className="absolute inset-x-0 bottom-0 bg-stage/80 px-4 py-3 text-center text-[14.5px] font-medium text-stage-text">Etikett in den Rahmen halten</p>
            <button type="button" onClick={() => { stop(); setState("idle"); }} aria-label="Kamera beenden"
              className="absolute right-3 top-3 grid h-12 w-12 place-items-center rounded-full bg-stage/80 text-stage-text hover:bg-stage"><Icon name="close" /></button>
          </>
        ) : (
          <button type="button" onClick={() => void start()} disabled={state === "starting"}
            className="group flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 text-stage-text">
            <span className={`grid h-20 w-20 place-items-center rounded-full bg-lime text-stage transition-transform duration-[200ms] ease-[var(--ar-easing)] group-hover:scale-105 group-active:scale-95 ${state === "starting" ? "motion-safe:animate-pulse" : ""}`}><Icon name="qr" /></span>
            <span className="text-[18px] font-semibold">{state === "starting" ? "Kamera startet …" : "Kamera starten"}</span>
            <span className="text-[13.5px] text-stage-muted">Etikett am Objekt oder QR an der Tür</span>
          </button>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void resolve(manual); }} className="mb-8">
        <label htmlFor="scan-code" className="mb-1.5 block text-[13.5px] font-medium">Oder Inventar-ID eingeben</label>
        <div className="flex gap-2">
          <input id="scan-code" className={`${inputCls} font-mono uppercase`} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="INV-0001" autoCapitalize="characters" spellCheck={false} inputMode="text" />
          <Button type="submit" variant="primary" disabled={!manual.trim()}>Öffnen</Button>
        </div>
      </form>

      {recent.length > 0 && data && (
        <section aria-labelledby="zuletzt">
          <h2 id="zuletzt" className="mb-2 text-[12.5px] font-semibold text-muted">Zuletzt geöffnet</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {recent.map((a) => (
              <li key={a.id}>
                <Link href={`/inventar/objekt?id=${a.id}`} className="group flex min-h-14 items-center gap-3 px-4 py-2 transition-colors duration-[120ms] hover:bg-selected">
                  <span className="font-mono text-[12.5px] text-muted">{a.assetTag}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{a.name}</span>
                    <span className="block truncate text-[12.5px] text-muted">{locationCode(a.locationId, data.locations)} · {locationPath(a.locationId, data.locations)}</span>
                  </span>
                  <Icon name="chevron-right" size={20} className="text-muted transition-transform duration-[120ms] group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {recent.length === 0 && <LinkButton href="/inventar" variant="quiet" className="-ml-3"><Icon name="inventory" size={20} />Zum Inventar</LinkButton>}
    </div>
  );
}
export default function ScanPage() {
  return <Suspense fallback={<Loading />}><Scan /></Suspense>;
}
