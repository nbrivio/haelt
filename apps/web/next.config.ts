import type { NextConfig } from "next";

/**
 * Statischer Export für GitHub Pages (ADR 0019). Pages setzt keine eigenen Antwort-Header:
 * die Content-Security-Policy steht als Meta-Tag im Root-Layout (`src/lib/csp.ts`).
 * `trailingSlash`: jede Seite als Ordner mit index.html. Sonst liefert Pages für /melden einen Fehler,
 * sobald es auch /melden/stand gibt (Ordner und Datei gleichen Namens), und QR-Links ins Leere.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  poweredByHeader: false,
  images: { unoptimized: true },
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
