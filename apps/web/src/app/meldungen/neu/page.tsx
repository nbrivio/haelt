"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import type { WorkOrder } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { preparePhoto } from "@/lib/photo";
import { BackLink, Button, cx, Field, Icon, inputCls, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";
import { LocationPicker } from "@/components/location-select";
import { PhotoField } from "@/components/photo-field";

const DRAFT_KEY = "a-real.draft.issue";
type Draft = { locationId: string; description: string; hazard: boolean };
function readDraft(): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    if (d) return d;
  } catch { /* kein Entwurf */ }
  return { locationId: "", description: "", hazard: false };
}

/** Fast capture: Foto, Ort, ein Satz. Der Entwurf übersteht Neuladen und Zurück (ohne Fotos). */
function Capture() {
  const params = useSearchParams();
  const assetId = params.get("asset");
  const ort = params.get("ort");
  const { repo, me, refresh } = useApp();
  const data = useData(async (r) => ({ locations: await r.locations(), asset: assetId ? await r.asset(assetId) : undefined }), [assetId]);
  const [draft] = useState(readDraft);
  const [pickedLocation, setLocationId] = useState(draft.locationId);
  const [description, setDescription] = useState(draft.description);
  const [hazard, setHazard] = useState(draft.hazard);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ order: WorkOrder | null } | null>(null);

  const locationId = pickedLocation || data?.asset?.locationId || (ort && data?.locations.some((l) => l.id === ort) ? ort : "");
  useEffect(() => {
    if (!saved) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ locationId, description, hazard }));
  }, [locationId, description, hazard, saved]);

  if (!data) return <Loading />;

  if (saved) {
    return (
      <div className="max-w-xl">
        <div className="mb-6 grid h-14 w-14 place-items-center rounded-lg bg-growth text-ground"><Icon name="check" /></div>
        <PageHeader title="Meldung erfasst" />
        {saved.order
          ? <Notice tone="danger">Gefahr gemeldet. Sichere den Bereich nach deiner Befugnis und folge dem Notfallprozess vor Ort. Ein kritischer Auftrag ist angelegt.</Notice>
          : <Notice>Die Meldung liegt im Eingang auf diesem Gerät. Es ist noch kein Server verbunden, deshalb wurde niemand benachrichtigt.</Notice>}
        <div className="flex flex-wrap gap-2">
          {saved.order && <LinkButton variant="primary" href={`/auftraege/detail?id=${saved.order.id}`}>Zum Auftrag</LinkButton>}
          <Button variant={saved.order ? "secondary" : "primary"} onClick={() => { setSaved(null); setTried(false); setDescription(""); setHazard(false); setFiles([]); }}>Weitere Meldung</Button>
          <LinkButton href="/" variant="quiet">Zur Übersicht</LinkButton>
        </div>
      </div>
    );
  }

  const save = async () => {
    setTried(true);
    if (!locationId || !description.trim()) return;
    setBusy(true); setError(null);
    try {
      const photos = await Promise.all(files.map((f) => preparePhoto(f)));
      const res = await repo.createIssue({ locationId, assetId: data.asset?.id ?? null, description, hazard }, photos, me);
      if (!res.ok) { setError(res.message ?? "Die Meldung konnte nicht gespeichert werden."); return; }
      sessionStorage.removeItem(DRAFT_KEY);
      refresh();
      setSaved({ order: res.value.order });
    } catch {
      setError("Ein Foto liess sich nicht verarbeiten. Wähle ein anderes Bild oder melde ohne Foto.");
    } finally { setBusy(false); }
  };

  return (
    <form className="max-w-xl" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <BackLink href={data.asset ? `/inventar/objekt?id=${data.asset.id}` : "/"}>{data.asset ? data.asset.name : "Areal"}</BackLink>
      <PageHeader title="Meldung erfassen" eyebrow={data.asset ? <span className="font-mono text-[13px]">{data.asset.assetTag}</span> : undefined} />
      {error && <Notice tone="danger">{error}</Notice>}

      <PhotoField files={files} onChange={setFiles} />
      <LocationPicker locations={data.locations} value={locationId} onChange={setLocationId}
        error={tried && !locationId ? "Wähle den Ort, damit die Meldung am richtigen Ort landet." : null} />
      <Field label="Was ist los?" hint="Ein Satz genügt." error={tried && !description.trim() ? "Beschreibe kurz, was los ist." : null}>
        <textarea className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} aria-invalid={tried && !description.trim() || undefined} placeholder="z. B. Wasserhahn tropft, Becken links" />
      </Field>

      <label className={cx("mb-6 flex min-h-16 cursor-pointer items-center gap-4 rounded-md border-2 p-4 transition-colors duration-[120ms]", hazard ? "border-danger bg-[#fbeeee] dark:bg-[#3a2222]" : "border-line bg-surface hover:bg-selected")}>
        <span className="min-w-0 flex-1">
          <span className={cx("flex items-center gap-1.5 font-semibold", hazard && "text-danger")}><Icon name="alert" size={20} />Gefahr für Personen</span>
          <span className="mt-0.5 block text-[14px] text-muted">{hazard ? "Erzeugt sofort einen kritischen Auftrag. Bei akuter Gefahr zuerst den Notfallprozess vor Ort auslösen; a—real ist kein Notfallkanal." : "Nur wenn sich jemand verletzen könnte."}</span>
        </span>
        <input type="checkbox" role="switch" className="peer sr-only" checked={hazard} onChange={(e) => setHazard(e.target.checked)} />
        <span aria-hidden className={cx("relative h-8 w-14 shrink-0 rounded-full border-2 transition-colors duration-[200ms] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--ar-ui-focus)]", hazard ? "border-danger bg-danger" : "border-control bg-concrete dark:bg-surface-2")}>
          <span className={cx("absolute top-0.5 h-6 w-6 rounded-full bg-surface shadow transition-[left] duration-[200ms] ease-ar", hazard ? "left-[26px]" : "left-0.5")} />
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant={hazard ? "danger" : "primary"} type="submit" disabled={busy} className={cx("w-full sm:w-auto", hazard && "!bg-danger !text-white hover:!bg-[#8a252a] dark:!text-[#161B19] dark:hover:!bg-[#ffb3ac]")}>
          {busy ? "Wird gespeichert …" : hazard ? "Gefahr melden" : "Meldung senden"}
        </Button>
        <Button variant="quiet" onClick={() => router.back()} className="w-full sm:w-auto">Abbrechen</Button>
      </div>
    </form>
  );
}
export default function CapturePage() {
  return <Suspense fallback={<Loading />}><Capture /></Suspense>;
}
