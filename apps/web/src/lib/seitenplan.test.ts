import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SEITENPLAN } from "./seitenplan";

const src = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(join(src, rel), "utf8");

/** Alle Seiten aus dem Ordner `app`: Gruppenordner wie «(app)» zählen nicht zur Adresse. */
function pages(dir = join(src, "app"), parts: string[] = []): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...pages(full, name.startsWith("(") ? parts : [...parts, name]));
    else if (name === "page.tsx") out.push(`/${parts.join("/")}`);
  }
  return out;
}
/** Steht in der Datei ein Link auf die Seite? Als Anfang einer Adresse in Anführungszeichen, mit oder ohne Abfrage. */
const links = (text: string, route: string) => new RegExp(`["'\`]${route.replace(/[/]/g, "\\/")}(?:["'\`?#/]|\\$\\{)`).test(text) || (route === "/" && /href="\/"/.test(text));

describe("Seitenplan", () => {
  const routes = pages();

  it("kennt jede Seite der App", () => {
    expect(routes.filter((r) => !(r in SEITENPLAN))).toEqual([]);
  });

  it("führt keine Seite, die es nicht gibt", () => {
    expect(Object.keys(SEITENPLAN).filter((r) => !routes.includes(r))).toEqual([]);
  });

  it("hat an jedem Zuhause einen Link auf die Seite", () => {
    const missing: string[] = [];
    for (const [route, { zuhause }] of Object.entries(SEITENPLAN)) {
      const datei = zuhause.art === "leiste" || zuhause.art === "menue" ? "components/shell.tsx"
        : zuhause.art === "umschalter" ? "components/section-tabs.tsx"
          : zuhause.art === "von" ? zuhause.datei : null;
      if (datei && !links(read(datei), route)) missing.push(`${route} fehlt in ${datei}`);
    }
    expect(missing).toEqual([]);
  });

  it("hängt jede Seite über ihr Zuhause an der Hauptleiste oder am Menü", () => {
    const lost: string[] = [];
    for (const route of Object.keys(SEITENPLAN)) {
      let at = route;
      for (let i = 0; i < 8; i++) {
        const z = SEITENPLAN[at]?.zuhause;
        if (!z) { lost.push(`${route}: ${at} ist nicht im Plan`); break; }
        if (z.art !== "von") break;
        at = z.seite;
        if (i === 7) lost.push(`${route}: dreht sich im Kreis`);
      }
    }
    expect(lost).toEqual([]);
  });

  it("zeigt im Bereich Areal alle Seiten des Umschalters als aktiv", () => {
    const shell = read("components/shell.tsx");
    const areal = Object.entries(SEITENPLAN).filter(([, v]) => v.zuhause.art === "umschalter" && v.zuhause.bereich === "Areal").map(([r]) => r);
    expect(areal.filter((r) => !shell.includes(`path.startsWith("${r}")`))).toEqual([]);
  });
});
