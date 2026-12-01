/**
 * Content-Security-Policy als Meta-Tag (GitHub Pages setzt keine Header, ADR 0019). Wirksam, nicht nur meldend.
 * Grenzen des Meta-Tags: `frame-ancestors` und Berichte gibt es nur als Header; gegen Einbetten schützt hier nichts.
 * 'unsafe-inline' bei Skripten: der statische Export legt die Daten der Seiten als kleine Inline-Skripte ab.
 */
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

export const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.geo.admin.ch",
  "font-src 'self' data:",
  ["connect-src 'self' https://api.open-meteo.com https://*.geo.admin.ch", supabase].filter(Boolean).join(" "),
  "worker-src 'self' blob:",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");
