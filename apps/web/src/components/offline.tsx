"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "./ui";

/** Hauptseiten, die ohne Netz öffnen sollen. */
const PATHS = ["/", "/offen/", "/anlaesse/", "/meldungen/detail/", "/einstellungen/", "/auftraege/", "/auftraege/detail/", "/auftraege/neu/", "/scan/", "/areal/", "/meldungen/neu/", "/inventar/", "/inventar/objekt/", "/inventar/neu/", "/wiederkehrend/", "/wiederkehrend/detail/", "/wiederkehrend/neu/", "/kontrollen/durchfuehren/", "/export/", "/team/", "/firmen/", "/lager/", "/auswertung/", "/areal/verwalten/"];

const subscribe = (cb: () => void) => { addEventListener("online", cb); addEventListener("offline", cb); return () => { removeEventListener("online", cb); removeEventListener("offline", cb); }; };

/** Meldet den Service Worker an (nur im ausgelieferten Build) und lässt ihn die App-Hülle vorhalten. */
export function OfflineReady() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let alive = true;
    navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then((reg) => {
      if (alive && navigator.onLine) reg.active?.postMessage({ type: "vorhalten", paths: PATHS });
    }).catch(() => { /* ohne Service Worker läuft die App wie bisher */ });
    return () => { alive = false; };
  }, []);
  return null;
}

/** Zeigt ruhig an, wenn das Gerät kein Netz hat. Gearbeitet wird normal weiter. */
export function OfflineBar() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p role="status" className="flex min-h-9 items-center justify-center gap-2 border-b border-line bg-surface-2 px-4 text-[12.5px] font-medium print:hidden">
      <Icon name="offline" size={16} />Kein Netz. Du kannst weiterarbeiten, alles bleibt auf diesem Gerät.
    </p>
  );
}
