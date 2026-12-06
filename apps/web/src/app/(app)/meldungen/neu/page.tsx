"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import { issueKindLabel, type IssueKind, type WorkOrder } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { preparePhoto } from "@/lib/photo";
import { BackLink, Button, cx, Field, Icon, inputCls, LinkButton, Loading, Notice, PageHeader, type IconName } from "@/components/ui";
import { LocationPicker } from "@/components/location-select";
import { PhotoField } from "@/components/photo-field";
import { Reveal, Tick } from "@/components/motion";
import { locationPath } from "@/lib/format";
import { readRecent, RECENT_ASSETS } from "@/lib/recent";

const DRAFT_KEY = "a-real.draft.issue";
type Draft = { locationId: string; description: string; kind: IssueKind | null };
/** Die vier Kacheln: eine Art pro Meldung. «Gefahr» legt sofort einen kritischen Auftrag an. */
const KINDS: { id: IssueKind; icon: IconName; cls: string }[] = [
  { id: "defect", icon: "maintenance", cls: "bg-lime" },
  { id: "dirty", icon: "cleaning", cls: "bg-sage" },
  { id: "missing", icon: "inventory", cls: "bg-mint" },
  { id: "hazard", icon: "alert", cls: "bg-hazard" },
];
function readDraft(): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    if (d) return { locationId: d.locationId ?? "", description: d.description ?? "", kind: d.kind ?? null };
  } catch { /* kein Entwurf */ }
  return { locationId: "", description: "", kind: null };
}

/** Melden: Ort, Art als Kachel, Foto. Text ist freiwillig. Der Entwurf übersteht Neuladen und Zurück (ohne Fotos). */
function Capture() {
  const params = useSearchParams();
  const assetId = params.get("asset");
  const ort = params.get("ort");
  const { repo, me, refresh } = useApp();
  const data = useData(async (r) => ({ locations: await r.locations(), assets: await r.assets(), asset: assetId ? await r.asset(assetId) : undefined }), [assetId]);
  const [draft] = useState(readDraft);
  const [pickedLocation, setLocationId] = useState(draft.locationId);
  const [description, setDescription] = useState(draft.description);
  const [kind, setKind] = useState<IssueKind | null>(draft.kind);
  const hazard = kind === "hazard";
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
    if (!saved) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ locationId, description, kind }));
  }, [locationId, description, kind, saved]);

  if (!data) return <Loading />;

  if (saved) {
    return (
      <div className="ar-in max-w-xl">
        <div className="ar-pop mb-6 grid h-14 w-14 place-items-center rounded-full bg-growth text-ground"><Tick size={30} delay={200} /></div>
        <PageHeader title="Meldung erfasst" />
        {saved.order
          ? <Notice tone="danger">Gefahr gemeldet. Bereich sichern, Notfallprozess vor Ort befolgen. Kritischer Auftrag ist angelegt.</Notice>
          : <Notice>Gespeichert auf diesem Gerät. Kein Server verbunden: Niemand wurde benachrichtigt.</Notice>}
        <div className="flex flex-wrap gap-2">
          {saved.order && <LinkButton variant="primary" href={`/auftraege/detail?id=${saved.order.id}`}>Zum Auftrag</LinkButton>}
          <Button variant={saved.order ? "secondary" : "primary"} onClick={() => { setSaved(null); setTried(false); setDescription(""); setKind(null); setFiles([]); }}>Weitere Meldung</Button>
          <LinkButton href="/offen" variant="quiet">Zu den Aufgaben</LinkButton>
        </div>
      </div>
    );
  }

  const fromScan = recent.scanned.map((id) => data.assets.find((a) => a.id === id)?.locationId).filter((x): x is string => !!x)[0];
  const suggestions = [...new Set([fromScan, ...recent.places].filter((x): x is string => !!x))]
    .map((id) => data.locations.find((l) => l.id === id && !l.archivedAt)).filter((l) => !!l).slice(0, 3);
  // Kachel oder Foto genügt: der Text ist dann freiwillig.
  const hasContent = !!kind || !!description.trim() || files.length > 0;
  const save = async () => {
    setTried(true);
    if (!locationId || !hasContent) return;
    setBusy(true); setError(null);
    try {
      const photos = await Promise.all(files.map((f) => preparePhoto(f)));
      const res = await repo.createIssue({ locationId, assetId: data.asset?.id ?? null, description: description.trim() || (kind ? issueKindLabel[kind] : "Siehe Foto"), hazard, kind }, photos, me);
      if (!res.ok) { setError(res.message ?? "Nicht gespeichert."); return; }
      sessionStorage.removeItem(DRAFT_KEY);
      refresh();
      setSaved({ order: res.value.order });
    } catch {
      setError("Foto nicht lesbar. Anderes Bild wählen oder ohne Foto melden.");
    } finally { setBusy(false); }
  };

  return (
    <form className="max-w-xl" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <BackLink href={data.asset ? `/inventar/objekt?id=${data.asset.id}` : "/"}>{data.asset ? data.asset.name : "Start"}</BackLink>
      <PageHeader title="Neue Meldung" eyebrow={data.asset ? <span className="font-mono text-[12.5px]">{data.asset.assetTag}</span> : undefined} />
      {error && <Notice tone="danger">{error}</Notice>}

      <LocationPicker locations={data.locations} value={locationId} onChange={setLocationId}
        error={tried && !locationId ? "Ort fehlt." : null} />
      {!locationId && suggestions.length > 0 && (
        <div className="-mt-3 mb-5 flex flex-wrap items-center gap-1.5" aria-label="Vorschläge für den Ort">
          {suggestions.map((l) => (
            <button key={l!.id} type="button" onClick={() => setLocationId(l!.id)} title={locationPath(l!.id, data.locations)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-control bg-surface px-3.5 text-[13.5px] font-semibold hover:bg-selected">
              <span className="font-mono text-[12px] text-muted">{l!.code}</span>{l!.name}{l!.id === fromScan && <span className="text-[12px] font-normal text-muted">· zuletzt gescannt</span>}
            </button>
          ))}
        </div>
      )}
      <fieldset className="mb-5">
        <legend className="mb-1.5 text-[13.5px] font-medium">Art</legend>
        <div role="radiogroup" aria-label="Art der Meldung" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(kind === k.id ? null : k.id)}
              className={cx("relative flex min-h-28 flex-col items-start justify-between rounded-lg p-4 text-left text-[#0A2724] ring-inset ring-[#0A2724] transition-[opacity,box-shadow,transform] duration-[180ms] ease-[var(--ar-easing)] active:scale-[0.97]", k.cls, kind && kind !== k.id && "opacity-45", kind === k.id ? "ring-[3px]" : "ring-0")}>
              <Icon name={k.icon} />
              {kind === k.id && <span className="ar-pop absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-[#0A2724] text-white"><Tick size={16} delay={60} /></span>}
              <span className="font-display text-[19px] font-medium leading-tight tracking-[-0.02em]">{issueKindLabel[k.id]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {hazard && <Reveal><Notice tone="danger">Legt einen kritischen Auftrag an. Akute Gefahr: zuerst Notfallprozess vor Ort. a—real ist kein Notfallkanal.</Notice></Reveal>}
      <PhotoField files={files} onChange={setFiles} />
      <Field label="Beschreibung (freiwillig)" error={tried && !hasContent ? "Art, Foto oder Text fehlt." : null}>
        <textarea className={inputCls} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} aria-invalid={tried && !hasContent || undefined} placeholder="z. B. Wasserhahn tropft, Becken links" />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button variant={hazard ? "danger" : "primary"} type="submit" disabled={busy} className={cx("w-full sm:w-auto", hazard && "!bg-danger !text-white hover:!bg-[#8a252a] dark:!text-[#0A2724] dark:hover:!bg-[#ffb3ac]")}>
          {busy ? "Speichert …" : hazard ? "Gefahr melden" : "Senden"}
        </Button>
        <Button variant="quiet" onClick={() => router.back()} className="w-full sm:w-auto">Abbrechen</Button>
      </div>
    </form>
  );
}
export default function CapturePage() {
  return <Suspense fallback={<Loading />}><Capture /></Suspense>;
}
