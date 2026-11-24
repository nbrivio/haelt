"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/lib/app";
import { Button, Field, inputCls, Notice, PageHeader } from "@/components/ui";

interface Detector { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

/** Ein Etikett enthält entweder die Scan-Adresse (…/scan?c=TOKEN) oder nur Token bzw. Inventarnummer. */
function extractCode(raw: string): string {
  try { return new URL(raw).searchParams.get("c") ?? raw; } catch { return raw; }
}

function Scan() {
  const { repo } = useApp();
  const router = useRouter();
  const preset = useSearchParams().get("c");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [manual, setManual] = useState("");
  const [state, setState] = useState<"idle" | "scanning" | "denied" | "unsupported">("idle");
  const [miss, setMiss] = useState<string | null>(null);

  const resolve = useCallback(async (raw: string) => {
    const code = extractCode(raw.trim());
    if (!code) return false;
    const asset = await repo.assetByToken(code);
    if (asset) { router.replace(`/inventar/objekt?id=${asset.id}`); return true; }
    setMiss(code);
    return false;
  }, [repo, router]);

  useEffect(() => {
    if (!preset) return;
    let alive = true;
    const code = extractCode(preset.trim());
    repo.assetByToken(code).then((asset) => {
      if (!alive) return;
      if (asset) router.replace(`/inventar/objekt?id=${asset.id}`); else setMiss(code);
    });
    return () => { alive = false; };
  }, [preset, repo, router]);
  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) { setState("unsupported"); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    } catch { setState("denied"); return; }
    setState("scanning");
    const v = video.current!;
    v.srcObject = stream.current;
    await v.play();
    const detector = new Ctor({ formats: ["qr_code"] });
    const loop = async () => {
      if (!stream.current) return;
      try {
        const hit = (await detector.detect(v))[0];
        if (hit && (await resolve(hit.rawValue))) { stop(); return; }
      } catch { /* Bild noch nicht bereit */ }
      setTimeout(loop, 350);
    };
    void loop();
  };

  return (
    <div className="max-w-xl">
      <PageHeader title="Scannen" eyebrow="QR-Etikett oder Inventarnummer" />
      {miss && <Notice tone="warning">Zu «{miss}» gibt es auf diesem Gerät kein Objekt.</Notice>}
      {state === "denied" && <Notice tone="warning">Die Kamera ist nicht freigegeben. Erlaube den Zugriff in den Browsereinstellungen oder gib den Code unten ein.</Notice>}
      {state === "unsupported" && <Notice>Dieser Browser kann QR-Codes nicht direkt lesen. Scanne das Etikett mit der Kamera-App des Geräts oder gib die Inventarnummer ein.</Notice>}
      <video ref={video} muted playsInline className={state === "scanning" ? "mb-4 aspect-[4/3] w-full rounded-xl bg-graphite object-cover" : "hidden"} />
      {state !== "scanning" && <Button variant="primary" className="mb-6" onClick={start}>Kamera starten</Button>}
      <form onSubmit={(e) => { e.preventDefault(); void resolve(manual); }}>
        <Field label="Code oder Inventarnummer" hint="Zum Beispiel HT-000001">
          <input className={inputCls} value={manual} onChange={(e) => setManual(e.target.value)} autoCapitalize="characters" />
        </Field>
        <Button type="submit">Objekt öffnen</Button>
      </form>
    </div>
  );
}
export default function ScanPage() {
  return <Suspense fallback={<p className="text-muted">Lädt …</p>}><Scan /></Suspense>;
}
