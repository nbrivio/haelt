import type { NextConfig } from "next";

/**
 * Sicherheits-Header für alle Antworten. Die Content-Security-Policy läuft vorerst nur im Meldemodus (Report-Only):
 * Der Browser meldet Verstösse in der Konsole, blockiert aber nichts. Scharf schalten, sobald Karte und Wetter damit geprüft sind.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.geo.admin.ch",
  "font-src 'self' data:",
  "connect-src 'self' https://api.open-meteo.com https://*.geo.admin.ch",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(), microphone=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Content-Security-Policy-Report-Only", value: csp },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Der Service Worker selbst wird nie zwischengespeichert, damit Updates sofort ankommen.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Die App ist lokal zuerst: Seiten zeichnen erst im Browser, sobald Gerät und Person feststehen (IndexedDB).
  // Die automatische Prüfung «Instant Navigation» meldet das auf jeder Seite; geprüft wird nur, was es ausdrücklich verlangt.
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
