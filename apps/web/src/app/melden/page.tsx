"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { issueKindLabel, type IssueKind } from "@a-real/domain";
import { meldenReady, place, send, toBase64, type Place, type SendError } from "@/lib/melden";
import { preparePhoto } from "@/lib/photo";
import { cx, Icon, type IconName } from "@/components/ui";
import { Reveal, Ring, Tick } from "@/components/motion";

const KINDS: { id: IssueKind; icon: IconName; cls: string; hint: string }[] = [
  { id: "defect", icon: "maintenance", cls: "bg-lime", hint: "Beamer, Storen, Licht, Tür" },
  { id: "dirty", icon: "cleaning", cls: "bg-sage", hint: "Boden, WC, Wand" },
  { id: "missing", icon: "inventory", cls: "bg-mint", hint: "Papier, Seife, Material" },
  { id: "hazard", icon: "alert", cls: "bg-hazard", hint: "Glas, Wasser, lose Teile" },
];
const errors: Record<SendError, string> = {
  limit: "Von diesem Gerät kamen eben schon mehrere Meldungen. Bitte später nochmals oder direkt beim Hauswart.",
  photo: "Das Foto liess sich nicht senden. Ohne Foto nochmals versuchen.",
  unknown: "Dieser QR-Code ist nicht mehr gültig. Bitte direkt beim Hauswart melden.",
  input: "Bitte kurz beschreiben, was los ist.",
  net: "Keine Verbindung. Bitte nochmals versuchen.",
};

/**
 * Meldung von aussen (ADR 0022). Lehrpersonen und Verwaltung scannen den QR an der Tür und melden in
 * zwanzig Sekunden, ohne Konto und ohne App. Der Ort steht fest. Keine Personen fotografieren.
 */
function Form() {
  const t = useSearchParams().get("t") ?? "";
  const [where, setWhere] = useState<Place | null | "error" | undefined>(undefined);
  const [kind, setKind] = useState<IssueKind | null>(null);
  const [text, setText] = useState("");
  const [contact, setContact] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SendError | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!meldenReady || !t) return;
    let alive = true;
    place(t).then((p) => { if (alive) setWhere(p); });
    return () => { alive = false; };
  }, [t]);
  // Name merken (nur auf diesem Gerät), damit die nächste Meldung schneller geht.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { try { setContact(localStorage.getItem("a-real.melden.name") ?? ""); } catch { /* privat */ } }, []);

  const ready = !!kind && (text.trim().length >= 3 || !!file);
  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      const photo = file ? { data: await toBase64(await preparePhoto(file, 1400)) } : null;
      const res = await send({ t, kind: kind!, description: text.trim(), contact: contact.trim() || null, photo, website: trap });
      if (!res.ok) { setError(res.error); return; }
      try { if (contact.trim()) localStorage.setItem("a-real.melden.name", contact.trim()); } catch { /* privat */ }
      setDone(res.status);
    } catch {
      setError("photo");
    } finally { setBusy(false); }
  };

  const shell = (children: React.ReactNode) => (
    <main className="min-h-dvh bg-canvas text-ink">
      <header className="bg-stage px-5 pb-8 pt-5 text-stage-text md:px-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/wordmark-concrete.svg" alt="a—real" width={88} height={25} />
        {where && where !== "error" && (
          <div className="mt-8">
            <p className="flex items-center gap-3 text-[14.5px] text-stage-muted"><span className="rounded-sm bg-lime px-2 py-1 font-mono text-[12.5px] leading-none text-[#0A2724]">{where.code}</span>{where.org}</p>
            <h1 className="mt-4 font-display text-[35px] font-normal leading-none tracking-[-0.03em]">{where.name}{where.building && <> <span className="font-light italic text-stage-dim">{where.building}</span></>}</h1>
          </div>
        )}
      </header>
      <div className="mx-auto max-w-xl px-5 pb-16 pt-6 md:px-0">{children}</div>
    </main>
  );

  if (!meldenReady) return shell(<p className="text-[16px]">Meldungen sind hier noch nicht eingerichtet.</p>);
  if (!t || where === null) return shell(<><h1 className="font-display text-[27px] leading-tight">Dieser QR-Code ist nicht gültig</h1><p className="mt-3 text-[16px] text-muted">Bitte direkt beim Hauswart melden.</p></>);
  if (where === undefined) return shell(<p aria-busy="true" className="text-muted">Lädt …</p>);
  if (where === "error") return shell(<><h1 className="font-display text-[27px] leading-tight">Keine Verbindung</h1><p className="mt-3 text-[16px] text-muted">Melden geht nur mit Netz. Bitte nochmals versuchen.</p></>);

  if (done) {
    return shell(
      <div className="motion-safe:animate-[ar-rise_240ms_cubic-bezier(0.2,0,0,1)]">
        <p className="ar-pop grid h-14 w-14 place-items-center rounded-full bg-lime text-[#0A2724]"><Tick size={30} delay={220} /></p>
        <h2 className="mt-6 font-display text-[30px] font-normal leading-tight tracking-[-0.02em]">Danke, ist angekommen.</h2>
        <p className="mt-3 text-[16px] text-muted">Die Hauswartung sieht die Meldung jetzt. Den Stand kannst du hier verfolgen; am besten den Link speichern.</p>
        <Link href={`/melden/stand?s=${done}`} className="mt-8 inline-flex min-h-14 items-center gap-2 rounded-full bg-primary px-7 text-[16px] font-semibold text-on-primary">Stand ansehen<Icon name="arrow-right" size={20} /></Link>
        <button type="button" onClick={() => { setDone(null); setKind(null); setText(""); setFile(null); }} className="ml-2 mt-8 inline-flex min-h-14 items-center rounded-full px-5 text-[16px] font-semibold underline underline-offset-4">Noch etwas melden</button>
      </div>,
    );
  }

  return shell(
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h2 className="font-display text-[24px] font-medium tracking-[-0.02em]">Was ist los?</h2>
      <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Art der Meldung">
        {KINDS.map((k) => (
          <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(kind === k.id ? null : k.id)}
            className={cx("relative flex min-h-28 flex-col items-start justify-between rounded-lg p-4 text-left text-[#0A2724] ring-inset ring-[#0A2724] transition-[opacity,box-shadow,transform] duration-[180ms] ease-[var(--ar-easing)] active:scale-[0.97]", k.cls, kind && kind !== k.id && "opacity-45", kind === k.id ? "ring-[3px]" : "ring-0")}>
            <Icon name={k.icon} />
            {kind === k.id && <span className="ar-pop absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-[#0A2724] text-white"><Tick size={16} delay={60} /></span>}
            <span><span className="block text-[16px] font-semibold">{issueKindLabel[k.id]}</span><span className="block text-[12.5px] opacity-75">{k.hint}</span></span>
          </button>
        ))}
      </div>
      {kind === "hazard" && (
        <Reveal><p role="note" className="mt-4 rounded-md border-2 border-danger p-4 text-[14.5px]">
          <span className="font-semibold">Akute Gefahr?</span> Bereich absichern und die Hauswartung direkt anrufen. Bei Feuer 118, Unfall 144, Polizei 117. Diese Meldung ersetzt keinen Notruf.
        </p></Reveal>
      )}
      <label className="mt-6 block">
        <span className="mb-1.5 block text-[14.5px] font-semibold">Kurz beschreiben</span>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="z. B. Beamer im Zimmer startet nicht"
          className="block w-full rounded-md border border-control bg-surface px-3 py-2.5 text-[16px] placeholder:text-muted" />
      </label>
      <label className="mt-5 flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-dashed border-control px-4 hover:bg-selected">
        {file ? <Tick key="ok" size={24} className="text-success" /> : <Icon name="camera" />}
        <span className="min-w-0 flex-1"><span className="block font-semibold">{file ? "Foto gewählt" : "Foto hinzufügen"}</span><span className="block text-[12.5px] text-muted">freiwillig · keine Personen fotografieren</span></span>
        {file && <button type="button" onClick={(e) => { e.preventDefault(); setFile(null); }} className="text-[13.5px] font-semibold underline">Entfernen</button>}
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <label className="mt-5 block">
        <span className="mb-1.5 block text-[14.5px] font-semibold">Wer meldet? <span className="font-normal text-muted">freiwillig, für Rückfragen</span></span>
        <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} placeholder="z. B. Frau Huber, 3. Klasse" autoComplete="name"
          className="block min-h-12 w-full rounded-md border border-control bg-surface px-3 py-2.5 text-[16px] placeholder:text-muted" />
      </label>
      {/* Nur für Programme: unsichtbar, nicht fokussierbar */}
      <input tabIndex={-1} aria-hidden autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} name="website" className="absolute left-[-9999px] h-px w-px opacity-0" />
      {error && <p role="alert" className="mt-5 font-semibold text-danger">{errors[error]}</p>}
      <button type="submit" disabled={!ready || busy} className="mt-8 inline-flex min-h-16 w-full items-center justify-center gap-3 rounded-full bg-primary px-8 text-[18px] font-semibold text-on-primary transition-[opacity,transform] duration-[160ms] active:scale-[0.98] disabled:opacity-50 sm:w-auto sm:min-w-72">
        {busy ? "Wird gesendet …" : "Melden"}{busy ? <Ring size={20} /> : <Icon name="arrow-right" size={20} />}
      </button>
      <p className="mt-4 text-[12.5px] text-muted">Gespeichert werden Ort, Text, Foto und (falls angegeben) dein Name. Die Hauswartung sieht die Meldung; sonst niemand.</p>
      <p className="mt-6 border-t border-line pt-4 text-[12.5px] text-muted">Vom Team der Hauswartung oder Reinigung? <Link href={`/scan?c=${encodeURIComponent(t)}`} className="font-semibold text-ink underline underline-offset-4">In a—real öffnen</Link></p>
    </form>,
  );
}

export default function MeldenPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-canvas" />}><Form /></Suspense>;
}
