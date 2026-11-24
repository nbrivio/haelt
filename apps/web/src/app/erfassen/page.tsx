"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { WorkOrder } from "@haelt/domain";
import { useApp, useData } from "@/lib/app";
import { preparePhoto } from "@/lib/photo";
import { Button, Card, Field, inputCls, LinkButton, Notice, PageHeader } from "@/components/ui";
import { LocationSelect } from "@/components/location-select";

const DRAFT_KEY = "haelt.draft.issue";
type Draft = { locationId: string; description: string; hazard: boolean };
function readDraft(): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    if (d) return d;
  } catch { /* kein Entwurf */ }
  return { locationId: "", description: "", hazard: false };
}

function Capture() {
  const assetId = useSearchParams().get("asset");
  const { repo, me, refresh } = useApp();
  const data = useData(async (r) => ({ locations: await r.locations(), asset: assetId ? await r.asset(assetId) : undefined }), [assetId]);
  // Entwurf übersteht Neuladen und Zurück-Navigation (ohne Fotos).
  const [draft] = useState(readDraft);
  const [pickedLocation, setLocationId] = useState(draft.locationId);
  const [description, setDescription] = useState(draft.description);
  const [hazard, setHazard] = useState(draft.hazard);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ order: WorkOrder | null } | null>(null);

  const locationId = pickedLocation || data?.asset?.locationId || "";
  useEffect(() => {
    if (!saved) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ locationId, description, hazard }));
  }, [locationId, description, hazard, saved]);

  if (!data) return <p className="text-muted" aria-busy="true">Lädt …</p>;

  if (saved) {
    return (
      <>
        <PageHeader title="Meldung gespeichert" />
        <Notice>Die Meldung liegt auf diesem Gerät im Eingang. Es ist noch kein Server verbunden: Niemand wurde benachrichtigt.</Notice>
        {saved.order && <Notice tone="danger">Gefahr gemeldet. Sichere den Bereich nach deiner Befugnis und folge dem Notfallprozess vor Ort. Ein kritischer Auftrag wurde angelegt.</Notice>}
        <div className="flex flex-wrap gap-2">
          {saved.order && <LinkButton variant="primary" href={`/aufgaben/detail?id=${saved.order.id}`}>Zum Auftrag</LinkButton>}
          <LinkButton href="/">Zu Heute</LinkButton>
          <Button onClick={() => { setSaved(null); setDescription(""); setHazard(false); setFiles([]); }}>Weitere Meldung</Button>
        </div>
      </>
    );
  }

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const photos = await Promise.all(files.map((f) => preparePhoto(f)));
      const res = await repo.createIssue({ locationId, assetId: data.asset?.id ?? null, description, hazard }, photos, me);
      if (!res.ok) { setError(res.message ?? "Die Meldung konnte nicht gespeichert werden."); return; }
      sessionStorage.removeItem(DRAFT_KEY);
      refresh();
      setSaved({ order: res.value.order });
    } catch {
      setError("Ein Foto konnte nicht verarbeitet werden. Bitte ein anderes Bild wählen oder ohne Foto senden.");
    } finally { setBusy(false); }
  };

  return (
    <form className="max-w-xl" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <PageHeader title="Meldung erfassen" eyebrow={data.asset ? `${data.asset.assetTag} · ${data.asset.name}` : undefined} />
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Foto (freiwillig)" hint="Bitte nur den Schaden fotografieren, keine Kinder und keine anderen Personen. Standortdaten im Bild werden entfernt.">
        <input className={inputCls} type="file" accept="image/*" capture="environment" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
      </Field>
      <Field label="Ort"><LocationSelect locations={data.locations} value={locationId} onChange={setLocationId} /></Field>
      <Field label="Was ist los?" hint="Ein Satz genügt."><textarea className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required /></Field>
      <Card className="mb-4">
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-[var(--danger)]" checked={hazard} onChange={(e) => setHazard(e.target.checked)} />
          <span className="font-semibold">Es besteht Gefahr für Personen</span>
        </label>
        {hazard && <p className="mt-2 text-[14px] text-danger">Bei akuter Gefahr zuerst den Notfallprozess vor Ort auslösen. hält. ist kein Notfallkanal.</p>}
      </Card>
      <Button variant="primary" type="submit" disabled={busy}>{busy ? "Speichert …" : "Meldung speichern"}</Button>
    </form>
  );
}
export default function CapturePage() {
  return <Suspense fallback={<p className="text-muted">Lädt …</p>}><Capture /></Suspense>;
}
