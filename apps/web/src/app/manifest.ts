import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "a—real",
    short_name: "a—real",
    description: "Dein ganzes Areal. Ein System.",
    lang: "de-CH",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F3F1E8",
    theme_color: "#0B2D24",
    icons: [
      { src: "/brand/app-icons/app-icon-primary-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/app-icons/app-icon-primary-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/app-icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
