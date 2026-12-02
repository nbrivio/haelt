"use client";
import Link from "next/link";
import { can } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { Icon, PageHeader, type IconName } from "@/components/ui";

/**
 * Einstellungen (ADR 0030): alles, was man selten braucht, an einem Ort, nach Rolle.
 * Die Leitung richtet Team, Areal, Firmen und Meldungen von aussen ein; alle sehen ihr Gerät.
 */
export default function SettingsPage() {
  const { me, org } = useApp();
  const lead = can(me.role, "site.configure");
  const items: { href: string; icon: IconName; title: string; text: string; show: boolean }[] = [
    { href: "/team", icon: "users", title: lead ? "Team und Abwesenheiten" : "Gerät und Abwesenheit", text: lead ? "Personen, Rollen, Vertretungen, Abgleich, dieses Gerät" : "Wer auf diesem Gerät arbeitet, Abgleich, Abwesenheit", show: true },
    { href: "/areal/verwalten", icon: "areal", title: "Areal verwalten", text: "Adresse, Gebäude, Aussenzonen, Räume und Plätze", show: can(me.role, "location.edit") },
    { href: "/areal/verwalten#absprunge", icon: "arrow-right", title: "Schnellzugriff fürs Team", text: "Links zu anderen Werkzeugen, die alle auf «Start» sehen", show: lead },
    { href: "/firmen", icon: "user", title: "Firmen", text: "Fachfirmen und Ansprechpersonen für Aufträge", show: true },
    { href: "/areal/qr", icon: "qr", title: "Meldungen von aussen", text: "QR-Codes für Türen, damit Lehrpersonen ohne Konto melden", show: can(me.role, "location.qr") },
  ];
  return (
    <>
      <PageHeader title="Einstellungen" eyebrow={org.name} />
      <ul className="grid gap-3 md:grid-cols-2">
        {items.filter((i) => i.show).map((i, n) => (
          <li key={i.href} className="ar-in" style={{ animationDelay: `${n * 30}ms` }}>
            <Link href={i.href} className="flex min-h-20 items-center gap-4 rounded-lg border border-line bg-surface px-4 py-3 transition-colors hover:border-primary">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-ground text-lime"><Icon name={i.icon} size={20} /></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{i.title}</span><span className="block text-[13.5px] text-muted">{i.text}</span></span>
              <Icon name="chevron-right" size={20} className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
