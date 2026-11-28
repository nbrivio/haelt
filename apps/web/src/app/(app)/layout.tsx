import type { ReactNode } from "react";
import { AppProvider } from "@/lib/app";
import { Shell } from "@/components/shell";

/** Alles hinter der Anmeldung: Daten auf dem Gerät, «Wer arbeitet?», Kopf und Navigation. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
