import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { themeBoot } from "@/lib/theme";
import { csp } from "@/lib/csp";

export const metadata: Metadata = {
  title: { default: "a—real", template: "%s · a—real" },
  description: "Dein ganzes Areal. Ein System.",
  applicationName: "a—real",
  manifest: "/manifest.webmanifest",
  // Geschlossene Anwendung: nicht in Suchmaschinen.
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/brand/app-icons/favicon.svg", type: "image/svg+xml" }, { url: "/brand/app-icons/favicon.ico", sizes: "any" }],
    apple: "/brand/app-icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "a—real", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#0A2724", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de-CH" suppressHydrationWarning>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={csp} />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
