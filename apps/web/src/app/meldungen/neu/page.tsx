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
import { locationPath } from "@/lib/format";
import { readRecent, RECENT_ASSETS } from "@/lib/recent";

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
  const data = useData(async (r) => ({ locations: await r.locations(), assets: await r.assets(), asset: assetId ? await r.asset(assetId) : undefined }), [assetId]);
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
  // Vorschläge für den Ort: zuletzt gescanntes Objekt, dann zuletzt gewählte Orte. Ein Tipp statt Suchen.
  const [recent, setRecent] = useState<{ scanned: string[]; places: string[] }>({ scanned: [], places: [] });
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setRecent({ scanned: readRecent(RECENT_ASSETS), places: readRecent("a-real.orte.zuletzt") }); }, []);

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
          <LinkButton href="/" variant="quiet">Zu Heute</LinkButton>
        </div>
      </div>
    );
  }

  const fromScan = recent.scanned.map((id) => data.assets.find((a) => a.id === id)?.locationId).filter((x): x is string => !!x)[0];
  const suggestions = [...new Set([fromScan, ...recent.places].filter((x): x is string => !!x))]
    .map((id) => data.locations.find((l) => l.id === id && !l.archivedAt)).filter((l) => !!l).slice(0, 3);
  // Ein Foto genügt: der Text ist dann freiwillig.
  const hasContent = !!description.trim() || files.length > 0;
  const save = async () => {
    setTried(true);
    if (!locationId || !hasContent) return;
    setBusy(true); setError(null);
    try {
      const photos = await Promise.all(files.map((f) => preparePhoto(f)));
      const res = await repo.createIssue({ locationId, assetId: data.asset?.id ?? null, description: description.trim() || "Siehe Foto", hazard }, photos, me);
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
      <BackLink href={data.asset ? `/inventar/objekt?id=${data.asset.id}` : "/"}>{data.asset ? data.asset.name : "Heute"}</BackLink>
      <PageHeader title="Meldung erfassen" eyebrow={data.asset ? <span className="font-mono text-[13px]">{data.asset.assetTag}</span> : undefined} />
      {error && <Notice tone="danger">{error}</Notice>}

      <PhotoField files={files} onChange={setFiles} />
      <LocationPicker locations={data.locations} value={locationId} onChange={setLocationId}
        error={tried && !locationId ? "Wähle den Ort, damit die Meldung am richtigen Ort landet." : null} />
      {!locationId && suggestions.length > 0 && (
        <div className="-mt-3 mb-5 flex flex-wrap items-center gap-1.5" aria-label="Vorschläge für den Ort">
          {suggestions.map((l) => (
            <button key={l!.id} type="button" onClick={() => setLocationId(l!.id)} title={locationPath(l!.id, data.locations)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-control bg-surface px-3.5 text-[14px] font-semibold hover:bg-selected">
              <span className="font-mono text-[12px] text-muted">{l!.code}</span>{l!.name}{l!.id === fromScan && <span className="text-[12px] font-normal text-muted">· zuletzt gescannt</span>}
            </button>
          ))}
        </div>
      )}
      <Field label={files.length ? "Was ist los? (freiwillig, das Foto genügt)" : "Was ist los?"} hint="Ein Satz genügt." error={tried && !hasContent ? "Mach ein Foto oder beschreibe kurz, was los ist." : null}>
        <textarea className={inputCls} rows={files.length ? 2 : 3} value={description} onChange={(e) => setDescription(e.target.value)} aria-invalid={tried && !hasContent || undefined} placeholder="z. B. Wasserhahn tropft, Becken links" />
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
