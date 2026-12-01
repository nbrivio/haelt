// Bündelt packages/server (mit packages/domain und zod) für die Supabase-Server-Funktionen.
// Ergebnis: supabase/functions/_shared/bundle.js (eingecheckt; die Prüfung kontrolliert, dass es aktuell ist).
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
await build({
  entryPoints: [`${root}packages/server/src/index.ts`],
  outfile: `${root}supabase/functions/_shared/bundle.js`,
  bundle: true, format: "esm", platform: "neutral", target: "es2022", mainFields: ["module", "main"],
  legalComments: "none", minify: true, logLevel: "warning",
  banner: { js: "// Gebaut aus packages/server mit `npm run build:functions`. Nicht von Hand ändern.\n// @ts-nocheck" },
});
console.log("supabase/functions/_shared/bundle.js gebaut");
