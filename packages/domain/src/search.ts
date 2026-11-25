/**
 * Orte finden, wie man sie nennt: Nummer, Name oder Rufname, auch kombiniert («zimmer 104»).
 * Reine Funktionen, damit Ort wählen und Befehlsleiste gleich rangieren.
 */
export const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

const words = (s: string) => normalize(s).split(/[\s\-_/.,·()]+/).filter(Boolean);

export interface Searchable { code?: string; name: string; aliases?: string[]; extra?: string }

/** Ein Treffer pro Feld, stärkster zuerst. 0 = kein Treffer für dieses Wort. */
function tokenScore(t: string, f: { code: string; codeParts: string[]; name: string; nameWords: string[]; aliases: string[]; aliasWords: string[]; extra: string }): number {
  if (f.code && t === f.code) return 100;
  if (f.aliases.includes(t)) return 95;
  if (f.codeParts.includes(t)) return 90;
  if (t === f.name) return 85;
  if (f.code && f.code.startsWith(t)) return 70;
  if (f.codeParts.some((p) => p.startsWith(t))) return 60;
  if (f.aliases.some((a) => a.startsWith(t)) || f.aliasWords.some((w) => w.startsWith(t))) return 55;
  if (f.nameWords.some((w) => w.startsWith(t))) return 50;
  if (f.name.includes(t) || f.aliases.some((a) => a.includes(t))) return 30;
  if (f.code.includes(t)) return 25;
  if (f.extra.includes(t)) return 10;
  return 0;
}

/**
 * Punktzahl für eine Suche. Jedes Wort der Suche muss irgendwo passen, sonst 0.
 * Exakte Nummer (auch Teil wie «104» in «B02-104») und Rufname schlagen Namensteile.
 */
export function searchScore(query: string, item: Searchable): number {
  const q = normalize(query);
  if (!q) return 0;
  const code = normalize(item.code ?? "");
  const name = normalize(item.name);
  const aliases = (item.aliases ?? []).map(normalize).filter(Boolean);
  const f = { code, codeParts: words(code), name, nameWords: words(name), aliases, aliasWords: aliases.flatMap(words), extra: normalize(item.extra ?? "") };
  // Ganze Eingabe als Rufname oder Name: stärkster Fall, auch mit Leerzeichen («halle 2»).
  if (aliases.includes(q)) return 1000;
  if (code && q === code) return 1000;
  if (q === name) return 950;
  const tokens = q.split(" ");
  let total = 0;
  for (const t of tokens) {
    const s = tokenScore(t, f);
    if (!s) return 0;
    total += s;
  }
  return total / tokens.length + (tokens.length > 1 ? 5 : 0);
}

/** Sortiert und filtert nach Punktzahl; bei Gleichstand bleibt die Reihenfolge der Eingabe. */
export function rankBy<T>(query: string, items: T[], toSearchable: (t: T) => Searchable): T[] {
  return items
    .map((it, i) => ({ it, i, s: searchScore(query, toSearchable(it)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.it);
}

/** Rufnamen bereinigen: getrimmt, ohne Doppel (auch nicht gleich wie Name oder Nummer), höchstens 8 à 32 Zeichen. */
export function cleanAliases(input: string[], loc: { name: string; code: string }): { ok: true; value: string[] } | { ok: false; message: string } {
  const out: string[] = [];
  const seen = new Set([normalize(loc.name), normalize(loc.code)]);
  for (const raw of input) {
    const a = raw.replace(/\s+/g, " ").trim();
    if (!a) continue;
    if (a.length > 32) return { ok: false, message: `«${a.slice(0, 20)}…» ist zu lang (höchstens 32 Zeichen).` };
    const n = normalize(a);
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(a);
  }
  if (out.length > 8) return { ok: false, message: "Höchstens 8 Rufnamen pro Ort." };
  return { ok: true, value: out };
}
