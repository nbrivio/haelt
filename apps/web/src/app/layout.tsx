import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppProvider } from "@/lib/app";
import { Shell } from "@/components/shell";

export const metadata: Metadata = {
  title: { default: "hält.", template: "%s · hält." },
  description: "Damit alles läuft. Betrieb, Inventar und Aufträge für Hauswartungsteams.",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = { themeColor: "#202520", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de-CH">
      <body>
        <AppProvider>
          <Shell>{children}</Shell>
        </AppProvider>
      </body>
    </html>
  );
}
