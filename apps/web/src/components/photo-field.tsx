"use client";
import { useEffect, useId, useState } from "react";
import { cx, Icon } from "./ui";

/**
 * Foto aufnehmen oder wählen. Eigene Oberfläche statt der Systemauswahl
 * («Choose Files»), mit Vorschau und Entfernen pro Bild.
 */
export function PhotoField({ files, onChange, label = "Foto", optional = true, required = false, hint }: {
  files: File[]; onChange(f: File[]): void; label?: string; optional?: boolean; required?: boolean; hint?: string;
}) {
  const id = useId();
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    // Vorschau-URLs folgen der Dateiauswahl
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  return (
    <div className="mb-5">
      <p className="mb-1.5 text-[13.5px] font-medium" id={`${id}-l`}>
        {label} {required ? <span className="font-normal text-danger">(Pflicht)</span> : optional && <span className="font-normal text-muted">(freiwillig)</span>}
      </p>
      <div className="flex flex-wrap items-stretch gap-2" aria-labelledby={`${id}-l`}>
        {previews.map((u, n) => (
          <span key={u} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={`Foto ${n + 1}`} className="h-24 w-24 rounded-md border border-line object-cover" />
            <button type="button" aria-label={`Foto ${n + 1} entfernen`} onClick={() => onChange(files.filter((_, i) => i !== n))}
              className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full border border-ground bg-surface text-ink shadow-sm hover:bg-selected">
              <Icon name="close" size={16} />
            </button>
          </span>
        ))}
        <label htmlFor={id}
          className={cx("flex cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-dashed border-control bg-surface font-semibold transition-colors duration-[120ms] hover:bg-selected focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--ar-ui-focus)]",
            files.length ? "h-24 w-24 flex-col text-[12.5px]" : "min-h-24 flex-1 px-4")}>
          <Icon name="camera" />{files.length ? "Weiteres" : "Foto aufnehmen oder wählen"}
          <input id={id} className="sr-only" type="file" accept="image/*" capture="environment" multiple
            onChange={(e) => { onChange([...files, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
        </label>
      </div>
      <p className="mt-1.5 text-[12.5px] text-muted">{hint ?? "Nur den Schaden, keine Kinder und keine anderen Personen. Standortdaten im Bild werden entfernt."}</p>
    </div>
  );
}
