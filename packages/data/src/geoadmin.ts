import type { GeoPoint } from "@a-real/domain";

/**
 * Adapter zu den Geodiensten des Bundes (geo.admin.ch), direkt aus dem Browser.
 * Geprüft am 24.11.2026 gegen docs.geo.admin.ch und Live-Antworten:
 * - Adresssuche: SearchServer type=locations, origins=address. attrs.featureId = «EGID_EDID», attrs.lat/lon in WGS84.
 * - Gebäude: MapServer/identify mit Envelope auf ch.bfs.gebaeude_wohnungs_register, GeoJSON-Punkte (ein Punkt je Eingang).
 * Nutzung: frei unter Fair Use (rund 20 Anfragen pro Minute im Schnitt), Quellenangabe Pflicht.
 * Keine Rasterabfragen über viele Ausschnitte: der Dienst sperrt solche Clients.
 */

export const GEOADMIN_API = "https://api3.geo.admin.ch/rest/services";
export const GWR_LAYER = "ch.bfs.gebaeude_wohnungs_register";
export const BASEMAP_STYLE = "https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json";
export const GEO_ATTRIBUTION = "Karte © swisstopo · Gebäude: BFS, Gebäude- und Wohnungsregister (GWR)";

export interface AddressHit {
  id: string;
  /** Lesbare Adresse ohne Markup, z. B. «St. Gallerstrasse 58, 9325 Roggwil TG». */
  label: string;
  street: string;
  place: string;
  egid: string | null;
  point: GeoPoint;
}

export interface GwrBuilding {
  egid: string;
  /** Alle Eingänge dieses Gebäudes, sortiert. */
  addresses: string[];
  /** Offizielle Gebäudebezeichnung, falls im Register geführt («Kirche», «Turnhalle»). */
  officialName: string | null;
  category: string | null;
  /** Grundfläche in m² laut Register. */
  area: number | null;
  floors: number | null;
  status: GwrStatus;
  point: GeoPoint;
}
export type GwrStatus = "planned" | "construction" | "existing" | "unusable" | "demolished" | "unknown";

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export class GeoServiceError extends Error {
  constructor(readonly kind: "network" | "http" | "format" | "rateLimit", message: string) { super(message); }
}

const stripTags = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const egidOf = (v: unknown): string | null => {
  const s = str(v)?.split("_")[0] ?? null;
  return s && /^[1-9]\d{0,8}$/.test(s) ? s : null;
};
const inCH = (p: GeoPoint) => p.lat > 45.7 && p.lat < 47.9 && p.lon > 5.8 && p.lon < 10.6;

/** Liest die Antwort des SearchServers. Unbekannte oder unvollständige Treffer werden übergangen. */
export function parseAddressSearch(body: unknown): AddressHit[] {
  if (!isObj(body) || !Array.isArray(body.results)) throw new GeoServiceError("format", "Unerwartete Antwort der Adresssuche");
  const out: AddressHit[] = [];
  for (const r of body.results) {
    if (!isObj(r) || !isObj(r.attrs)) continue;
    const a = r.attrs;
    if (a.origin !== undefined && a.origin !== "address") continue;
    const lat = num(a.lat), lon = num(a.lon), raw = str(a.label);
    if (lat === null || lon === null || !raw || !inCH({ lat, lon })) continue;
    // Label: «Strasse 58 <b>9325 Roggwil TG</b>»
    const m = raw.match(/^(.*?)\s*<b>(.*?)<\/b>/i);
    const street = stripTags(m?.[1] ?? raw);
    const place = stripTags(m?.[2] ?? "");
    out.push({
      id: String(r.id ?? a.featureId ?? `${lat},${lon}`),
      label: place ? `${street}, ${place}` : street,
      street, place,
      egid: egidOf(a.featureId),
      point: { lat, lon },
    });
  }
  return out;
}

const STATUS: Record<number, GwrStatus> = { 1001: "planned", 1002: "planned", 1003: "construction", 1004: "existing", 1005: "unusable", 1007: "demolished", 1008: "demolished" };

/** Gebäudeklassen nach GWR-Merkmalskatalog (Auswahl, die im Hauswartsalltag vorkommt). */
const GKLAS: Record<number, string> = {
  1110: "Wohngebäude, 1 Wohnung", 1121: "Wohngebäude, 2 Wohnungen", 1122: "Wohngebäude, 3+ Wohnungen", 1130: "Wohngebäude für Gemeinschaften",
  1211: "Hotel", 1212: "Kurzfristige Beherbergung", 1220: "Bürogebäude", 1230: "Gross- und Einzelhandel", 1231: "Restaurant, Bar",
  1241: "Verkehr, Kommunikation", 1242: "Garage", 1251: "Industriegebäude", 1252: "Behälter, Silo, Lager", 1261: "Kultur und Freizeit",
  1262: "Museum, Bibliothek", 1263: "Schulgebäude", 1264: "Spital, Pflege", 1265: "Sporthalle", 1271: "Landwirtschaft",
  1272: "Kirche, Kultusgebäude", 1273: "Denkmal", 1274: "Sonstiger Hochbau", 1275: "Kollektive Unterkunft",
  1276: "Tierhaltung", 1277: "Pflanzenbau", 1278: "Landwirtschaft, übrige",
};
const GKAT: Record<number, string> = {
  1010: "Provisorische Unterkunft", 1020: "Wohngebäude", 1030: "Wohngebäude mit Nebennutzung", 1040: "Gebäude mit teilweiser Wohnnutzung",
  1060: "Gebäude ohne Wohnnutzung", 1080: "Sonderbau",
};

/**
 * Liest eine Identify-Antwort (GeoJSON, sr=4326) und fasst Einträge je EGID zusammen:
 * Das Register führt pro Eingang einen Eintrag, ein Schulhaus kann also mehrfach vorkommen.
 */
export function parseGwrIdentify(body: unknown): GwrBuilding[] {
  if (!isObj(body) || !Array.isArray(body.results)) throw new GeoServiceError("format", "Unerwartete Antwort des Gebäuderegisters");
  const byEgid = new Map<string, GwrBuilding>();
  for (const r of body.results) {
    if (!isObj(r)) continue;
    const p = isObj(r.properties) ? r.properties : isObj(r.attributes) ? r.attributes : null;
    if (!p) continue;
    const egid = egidOf(p.egid ?? r.featureId);
    if (!egid) continue;
    let point: GeoPoint | null = null;
    if (isObj(r.geometry) && Array.isArray(r.geometry.coordinates)) {
      const [lon, lat] = r.geometry.coordinates.map(num);
      if (lat != null && lon != null) point = { lat, lon };
    }
    if (!point || !inCH(point)) continue;
    const address = str(p.strname_deinr) ?? str(p.label);
    const plz = str(p.dplz4) ?? str(p.plz_plz6)?.split("/")[0] ?? null;
    const town = str(p.dplzname);
    const full = address ? [address, [plz, town].filter(Boolean).join(" ")].filter(Boolean).join(", ") : null;
    const gklas = num(p.gklas), gkat = num(p.gkat), gstat = num(p.gstat);
    const prev = byEgid.get(egid);
    if (prev) {
      if (full && !prev.addresses.includes(full)) prev.addresses.push(full);
      continue;
    }
    const official = str(p.gbez);
    byEgid.set(egid, {
      egid,
      addresses: full ? [full] : [],
      // Register-Platzhalter wie «unterirdisches_Gebäude» lesbar machen.
      officialName: official ? official.replace(/_/g, " ") : null,
      category: (gklas != null && GKLAS[gklas]) || (gkat != null && GKAT[gkat]) || null,
      area: num(p.garea),
      floors: num(p.gastw),
      status: gstat != null ? STATUS[gstat] ?? "unknown" : "unknown",
      point,
    });
  }
  for (const b of byEgid.values()) b.addresses.sort((a, c) => a.localeCompare(c, "de-CH", { numeric: true }));
  return [...byEgid.values()];
}

/** Nur Gebäude, die es heute gibt oder die gebaut werden; abgebrochene nie anbieten. */
export const isSelectable = (b: GwrBuilding) => b.status !== "demolished";

export interface Bounds { west: number; south: number; east: number; north: number }

/** Ausschnitt um einen Punkt, Halbbreite in Metern. */
export function boundsAround(p: GeoPoint, halfMeters: number): Bounds {
  const dLat = halfMeters / 111_320;
  const dLon = halfMeters / (111_320 * Math.cos((p.lat * Math.PI) / 180));
  return { west: p.lon - dLon, south: p.lat - dLat, east: p.lon + dLon, north: p.lat + dLat };
}

/** Grösster Ausschnitt, den wir in einer Abfrage holen (ca. 600 × 600 m). Grössere Ausschnitte werden abgelehnt, nicht gekachelt. */
export const MAX_QUERY_SPAN_M = 600;
export function spanMeters(b: Bounds): number {
  const midLat = (b.north + b.south) / 2;
  return Math.max((b.north - b.south) * 111_320, (b.east - b.west) * 111_320 * Math.cos((midLat * Math.PI) / 180));
}

export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6_371_000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function getJson(fetchFn: Fetch, url: string, signal?: AbortSignal): Promise<unknown> {
  let res;
  try {
    res = await fetchFn(url, { signal });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw e;
    throw new GeoServiceError("network", "Keine Verbindung zu den Geodiensten des Bundes");
  }
  if (res.status === 429 || res.status === 403) throw new GeoServiceError("rateLimit", "Zu viele Anfragen. Bitte einen Moment warten.");
  if (!res.ok) throw new GeoServiceError("http", `Geodienst antwortet mit Status ${res.status}`);
  return res.json();
}

export class GeoAdminClient {
  private cache = new Map<string, unknown>();
  constructor(private fetchFn: Fetch = (u, i) => fetch(u, i), private base = GEOADMIN_API) {}

  /** Adressvorschläge. Erst ab 3 Zeichen; der Aufrufer entprellt die Eingabe. */
  async searchAddress(text: string, signal?: AbortSignal): Promise<AddressHit[]> {
    const q = text.trim().replace(/\s+/g, " ");
    if (q.length < 3) return [];
    const words = q.split(" ").slice(0, 10).join(" ");
    const url = `${this.base}/ech/SearchServer?type=locations&origins=address&limit=8&sr=4326&searchText=${encodeURIComponent(words)}`;
    return parseAddressSearch(await this.cached(url, signal));
  }

  /** Gebäude im Ausschnitt, eine einzige Abfrage (max. 200 Einträge laut Dienst). */
  async buildingsIn(b: Bounds, signal?: AbortSignal): Promise<GwrBuilding[]> {
    if (spanMeters(b) > MAX_QUERY_SPAN_M * 1.05) throw new GeoServiceError("format", "Ausschnitt zu gross. Bitte näher heranzoomen.");
    const r = (n: number) => n.toFixed(6);
    const geometry = [r(b.west), r(b.south), r(b.east), r(b.north)].join(",");
    const url = `${this.base}/ech/MapServer/identify?geometryType=esriGeometryEnvelope&geometry=${geometry}`
      + `&geometryFormat=geojson&tolerance=0&layers=all:${GWR_LAYER}&sr=4326&returnGeometry=true&limit=200&lang=de`;
    return parseGwrIdentify(await this.cached(url, signal));
  }

  private async cached(url: string, signal?: AbortSignal) {
    if (this.cache.has(url)) return this.cache.get(url);
    const body = await getJson(this.fetchFn, url, signal);
    if (this.cache.size > 50) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(url, body);
    return body;
  }
}
