import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "hält.",
    short_name: "hält.",
    description: "Damit alles läuft. Betrieb, Inventar und Aufträge für Hauswartungsteams.",
    lang: "de-CH",
    start_url: "/",
    display: "standalone",
    background_color: "#faf9f5",
    theme_color: "#202520",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
