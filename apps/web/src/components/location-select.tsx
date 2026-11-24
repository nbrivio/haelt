"use client";
import type { Location } from "@haelt/domain";
import { locationPath } from "@/lib/format";
import { inputCls } from "./ui";

/** Auswahl eines Ortes. Räume und Aussenzonen zuerst, weil dort gearbeitet wird. */
export function LocationSelect({ locations, value, onChange }: { locations: Location[]; value: string; onChange(id: string): void }) {
  const options = locations
    .filter((l) => l.type !== "site" && !l.archivedAt)
    .map((l) => ({ id: l.id, label: `${locationPath(l.id, locations)} (${l.code})` }))
    .sort((a, b) => a.label.localeCompare(b.label, "de"));
  return (
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} required>
      <option value="">Ort wählen</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}
