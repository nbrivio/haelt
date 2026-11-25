"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { nextCode, siteCodeFrom, type BuildingDraft, type SiteDraft, type ZoneDraft } from "@a-real/domain";
import type { AddressHit, GwrBuilding } from "@a-real/data";
import type { Footprint } from "@/lib/geo";

/** Gebäude im Entwurf, mit Zusatzinfos nur für Karte und Liste (werden nicht gespeichert). */
export interface PickedBuilding extends BuildingDraft {
  gwr: GwrBuilding | null;
  footprint: Footprint | null;
  /** Höhe aus der swisstopo-Grundkarte, nur für die 3D-Vorschau. */
  height: number | null;
}

export interface OnboardingState {
  address: AddressHit | null;
  siteName: string;
  siteCode: string;
  /** Hat die Person Name/Code des Standorts selbst geändert? Dann nicht mehr automatisch vorschlagen. */
  siteTouched: boolean;
  buildings: PickedBuilding[];
  zones: ZoneDraft[];
}

const EMPTY: OnboardingState = { address: null, siteName: "", siteCode: "", siteTouched: false, buildings: [], zones: [] };
const key = (orgId: string) => `a-real.onboarding.${orgId}`;
const uid = () => crypto.randomUUID().slice(0, 8);

function load(orgId: string): OnboardingState | null {
  try {
    const raw = localStorage.getItem(key(orgId));
    if (!raw) return null;
    const s = JSON.parse(raw) as OnboardingState;
    return s && Array.isArray(s.buildings) && Array.isArray(s.zones) ? { ...EMPTY, ...s } : null;
  } catch {
    return null;
  }
}

/** Ortsname ohne PLZ: «9325 Roggwil TG» → «Roggwil TG». */
export const placeName = (a: AddressHit) => a.place.replace(/^\d{4}\s*/, "");

/**
 * Zustand des Onboardings. Der Entwurf wird laufend lokal gesichert:
 * Zurück-Navigation und Neuladen dürfen keine Arbeit verlieren (Spec, Kapitel 04).
 */
export function useOnboarding(orgId: string, takenCodes: string[]) {
  const [state, setState] = useState<OnboardingState>(EMPTY);
  const [restored, setRestored] = useState(false);
  const ready = useRef(false);

  useEffect(() => {
    const s = load(orgId);
    // Einmalig nach dem Mounten: localStorage gibt es erst im Browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (s && (s.address || s.buildings.length || s.zones.length)) { setState(s); setRestored(true); }
    ready.current = true;
  }, [orgId]);

  useEffect(() => {
    if (!ready.current) return;
    try {
      if (state.address || state.buildings.length || state.zones.length) localStorage.setItem(key(orgId), JSON.stringify(state));
      else localStorage.removeItem(key(orgId));
    } catch { /* Speicher voll oder gesperrt: Entwurf bleibt im Speicher der Seite. */ }
  }, [orgId, state]);

  const codesInUse = useCallback(
    (s: OnboardingState) => [...takenCodes, s.siteCode, ...s.buildings.map((b) => b.code), ...s.zones.map((z) => z.code)],
    [takenCodes],
  );

  const setAddress = useCallback((a: AddressHit | null) => setState((s) => {
    if (!a) return { ...s, address: null };
    if (s.siteTouched) return { ...s, address: a };
    const place = placeName(a);
    const code = nextFree(siteCodeFrom(place), takenCodes);
    return { ...s, address: a, siteName: place ? `Areal ${place}` : a.street, siteCode: code };
  }), [takenCodes]);

  const setSite = useCallback((patch: { siteName?: string; siteCode?: string }) => setState((s) => ({ ...s, ...patch, siteTouched: true })), []);

  const toggleGwr = useCallback((b: GwrBuilding, extra?: { footprint: Footprint | null; height: number | null }) => setState((s) => {
    const existing = s.buildings.find((x) => x.egid === b.egid);
    if (existing) return { ...s, buildings: s.buildings.filter((x) => x !== existing) };
    const street = b.addresses[0]?.split(",")[0] ?? `Gebäude ${b.egid}`;
    const picked: PickedBuilding = {
      key: `g-${b.egid}`, name: b.officialName ?? street, code: nextCode("B", codesInUse(s)),
      egid: b.egid, point: b.point, addresses: b.addresses, geoSource: "gwr",
      gwr: b, footprint: extra?.footprint ?? null, height: extra?.height ?? null,
    };
    return { ...s, buildings: [...s.buildings, picked] };
  }), [codesInUse]);

  const addManual = useCallback((point: PickedBuilding["point"], footprint: Footprint | null, height: number | null) => setState((s) => ({
    ...s,
    buildings: [...s.buildings, {
      key: `m-${uid()}`, name: "", code: nextCode("B", codesInUse(s)), egid: null, point, addresses: [], geoSource: "manual",
      gwr: null, footprint, height,
    }],
  })), [codesInUse]);

  const updateBuilding = useCallback((k: string, patch: Partial<PickedBuilding>) => setState((s) => ({
    ...s, buildings: s.buildings.map((b) => (b.key === k ? { ...b, ...patch } : b)),
  })), []);
  const removeBuilding = useCallback((k: string) => setState((s) => ({ ...s, buildings: s.buildings.filter((b) => b.key !== k) })), []);

  const addZone = useCallback((name = "") => setState((s) => ({ ...s, zones: [...s.zones, { key: `z-${uid()}`, name, code: nextCode("Z", codesInUse(s)) }] })), [codesInUse]);
  const updateZone = useCallback((k: string, patch: Partial<ZoneDraft>) => setState((s) => ({ ...s, zones: s.zones.map((z) => (z.key === k ? { ...z, ...patch } : z)) })), []);
  const removeZone = useCallback((k: string) => setState((s) => ({ ...s, zones: s.zones.filter((z) => z.key !== k) })), []);

  const reset = useCallback(() => { setState(EMPTY); setRestored(false); }, []);

  const toDraft = (s: OnboardingState): SiteDraft => ({
    name: s.siteName, code: s.siteCode, address: s.address?.label ?? null, point: s.address?.point ?? null,
    buildings: s.buildings.map(({ key: k, name, code, egid, point, addresses, geoSource }) => ({ key: k, name, code, egid, point, addresses, geoSource })),
    zones: s.zones,
  });

  return { state, restored, setAddress, setSite, toggleGwr, addManual, updateBuilding, removeBuilding, addZone, updateZone, removeZone, reset, draft: toDraft(state) };
}

function nextFree(prefix: string, taken: string[]) {
  const t = new Set(taken.map((c) => c.toLowerCase()));
  if (!t.has(prefix.toLowerCase())) return prefix;
  for (let i = 2; i < 100; i++) if (!t.has(`${prefix}${i}`.toLowerCase())) return `${prefix}${i}`;
  return prefix;
}
