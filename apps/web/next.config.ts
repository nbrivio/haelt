import type { NextConfig } from "next";

/**
 * Statischer Export für GitHub Pages (ADR 0019). Pages setzt keine eigenen Antwort-Header:
 * die Content-Security-Policy steht als Meta-Tag im Root-Layout (`src/lib/csp.ts`).
 */
const nextConfig: NextConfig = {
  output: "export",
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
