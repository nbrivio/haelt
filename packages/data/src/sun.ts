import type { GeoPoint } from "@a-real/domain";

/**
 * Sonnenstand für einen Ort und Zeitpunkt (vereinfachter Algorithmus nach NOAA, auf rund 0,5° genau).
 * Reicht für Schatten im Bild des Areals: welche Seite im Licht liegt, wo Reif liegen bleibt.
 */
export interface SunPosition {
  /** Höhe über dem Horizont in Grad; negativ in der Nacht. */
  altitude: number;
  /** Himmelsrichtung in Grad, ab Norden im Uhrzeigersinn (90 = Ost, 180 = Süd). */
  azimuth: number;
}

const rad = Math.PI / 180;

export function sunPosition(p: GeoPoint, at: Date): SunPosition {
  const jd = at.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const lst = (gmst * 15 + p.lon) * rad;
  const ha = lst - ra;
  const lat = p.lat * rad;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha));
  return { altitude: alt / rad, azimuth: ((az / rad) % 360 + 360) % 360 };
}
