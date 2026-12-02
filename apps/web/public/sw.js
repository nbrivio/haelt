/*
 * a—real · Service Worker: die App öffnet auch ohne Netz.
 * Die Daten liegen ohnehin auf dem Gerät (IndexedDB); hier geht es nur um die App-Hülle:
 * Seiten, Skripte, Schriften und Zeichen. Wetter und Karte bleiben dem Netz überlassen.
 */
const CACHE = "a-real-huelle-v3"; // v3: Seiten mit Schrägstrich am Ende (trailingSlash), alter Vorrat wird verworfen
const STATIC = ["/_next/static/", "/brand/"];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("a-real-huelle-") && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

const pageKey = (url) => new Request(new URL(url.pathname, self.location.origin).toString());

/** Seiten und alles, was sie laden, vorab holen: danach öffnet jede Hauptseite ohne Netz. */
async function precache(paths) {
  const cache = await caches.open(CACHE);
  const assets = new Set(["/brand/icons/sprite.svg", "/brand/logos/wordmark-ground.svg", "/brand/logos/wordmark-concrete.svg", "/brand/logos/mark-ground.svg"]);
  for (const path of paths) {
    try {
      const res = await fetch(path, { credentials: "same-origin" });
      // Ohne Anmeldung leitet der Server auf /login um: das gehört nicht unter die Adresse der Seite in den Vorrat.
      if (!res.ok || res.redirected) continue;
      const html = await res.clone().text();
      await cache.put(pageKey(new URL(path, self.location.origin)), res);
      for (const m of html.matchAll(/\/_next\/static\/[A-Za-z0-9_\-./~%@]+/g)) assets.add(m[0]);
    } catch { /* ohne Netz: beim nächsten Mal */ }
  }
  await Promise.all([...assets].map(async (a) => {
    try { if (!(await cache.match(a))) { const r = await fetch(a); if (r.ok) await cache.put(a, r); } } catch { /* einzelne Datei fehlt */ }
  }));
}
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "vorhalten" && Array.isArray(event.data.paths)) event.waitUntil(precache(event.data.paths));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Unveränderliche Dateien: zuerst aus dem Vorrat.
  if (STATIC.some((p) => url.pathname.startsWith(p))) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    })());
    return;
  }

  // Seitenwechsel innerhalb der App (Daten für den Router): Netz; ohne Netz lädt der Browser die Seite ganz aus dem Vorrat.
  if (url.searchParams.has("_rsc") || req.headers.get("rsc")) return;

  // Seiten: zuerst das Netz (immer aktuell), ohne Netz aus dem Vorrat.
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(pageKey(url), res.clone());
        return res;
      } catch {
        return (await cache.match(pageKey(url))) ?? (await cache.match(pageKey(new URL("/", self.location.origin)))) ?? Response.error();
      }
    })());
  }
});
