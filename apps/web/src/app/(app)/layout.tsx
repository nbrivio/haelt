import type { ReactNode } from "react";
import { AppProvider } from "@/lib/app";
import { Shell } from "@/components/shell";
import { AuthGate } from "@/components/auth-gate";

/** Alles hinter der Anmeldung: Daten auf dem Gerät, «Wer arbeitet?», Kopf und Navigation. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <AppProvider>
        <Shell>{children}</Shell>
      </AppProvider>
    </AuthGate>
  );
}
