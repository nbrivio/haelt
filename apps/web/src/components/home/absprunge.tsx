"use client";
import Link from "next/link";
import { useState } from "react";
import { can, SiteLink, type Location } from "@a-real/domain";
import { useApp } from "@/lib/app";
import { usePersisted } from "@/lib/persist";
import { Sheet } from "@/components/sheet";
import { Button, cx, Field, Icon, inputCls, type IconName } from "@/components/ui";

/** Ziele in a—real, aus denen jede Person ihre Absprünge wählt. */
export const INTERNAL: { key: string; label: string; href: string; icon: IconName }[] = [
  { key: "melden", label: "Melden", href: "/meldungen/neu", icon: "plus" },
  { key: "scan", label: "Scannen", href: "/scan", icon: "qr" },
  { key: "areal", label: "Areal", href: "/areal", icon: "areal" },
  { key: "anlaesse", label: "Anlässe", href: "/anlaesse", icon: "calendar" },
  { key: "wiederkehrend", label: "Wiederkehrend", href: "/wiederkehrend", icon: "repeat" },
  { key: "erledigt", label: "Erledigt", href: "/offen?ansicht=erledigt", icon: "check" },
  { key: "lager", label: "Lager", href: "/lager", icon: "equipment" },
  { key: "inventar", label: "Inventar", href: "/inventar", icon: "inventory" },
  { key: "export", label: "Export", href: "/export", icon: "export" },
  { key: "winterdienst", label: "Winterdienst-Nachweis", href: "/auswertung/winterdienst", icon: "report" },
  { key: "auswertung", label: "Bericht", href: "/auswertung", icon: "report" },
  { key: "rapport", label: "Monatsrapport", href: "/auswertung/rapport", icon: "report" },
  { key: "firmen", label: "Firmen", href: "/firmen", icon: "user" },
  { key: "team", label: "Team", href: "/team", icon: "users" },
];
/** Vorgabe: nur, was nicht schon in der Navigation steht (ADR 0029). */
const DEFAULT = ["wiederkehrend", "lager", "export", "winterdienst"];

interface Mine { internal: string[]; external: SiteLink[] }
const host = (url: string) => { try { return new URL(url).host.replace(/^www\./, ""); } catch { return url; } };

/**
 * Absprünge auf «Start» (ADR 0028): Ziele in a—real nach Wahl, Links der Leitung fürs ganze Team (beim Areal gespeichert)
 * und eigene Links (auf diesem Gerät, pro Person). Fremde Werkzeuge öffnen in einem neuen Fenster, mit sichtbarer Domain.
 */
export function Absprunge({ site }: { site: Location }) {
  const { me } = useApp();
  const [mine, setMine] = usePersisted<Mine>(`start.absprunge.${me.id}`, { internal: DEFAULT, external: [] });
  const [editing, setEditing] = useState(false);
  const team = site.links ?? [];
  const internal = mine.internal.map((k) => INTERNAL.find((i) => i.key === k)).filter((x): x is (typeof INTERNAL)[number] => !!x);
  const tile = "group flex min-h-[4.5rem] min-w-0 items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 transition-colors duration-[120ms] hover:border-primary active:scale-[0.98] [transition-property:border-color,transform]";
  return (
    <section aria-labelledby="absprunge-h">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="absprunge-h" className="text-[13.5px] font-semibold uppercase tracking-[0.08em] text-muted">Schnellzugriff</h2>
        <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-semibold text-muted hover:bg-selected hover:text-ink"><Icon name="edit" size={16} />Anpassen</button>
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {internal.map((i) => (
          <li key={i.key}>
            <Link href={i.href} className={tile}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-ground text-lime transition-transform duration-[200ms] ease-[var(--ar-easing)] group-hover:-translate-y-0.5"><Icon name={i.icon} size={20} /></span>
              <span className="min-w-0 truncate text-[14.5px] font-semibold">{i.label}</span>
            </Link>
          </li>
        ))}
        {[...team.map((l) => ({ ...l, team: true })), ...mine.external.map((l) => ({ ...l, team: false }))].map((l) => (
          <li key={`${l.team ? "t" : "m"}-${l.url}`}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className={tile}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line text-ink"><Icon name="arrow-right" size={20} className="-rotate-45 transition-transform duration-[200ms] ease-[var(--ar-easing)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
              <span className="min-w-0">
                <span className="block truncate text-[14.5px] font-semibold">{l.title}</span>
                <span className="block truncate font-mono text-[11.5px] text-muted">{host(l.url)}{l.team ? " · Team" : ""}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {editing && <EditSheet mine={mine} onSave={(m) => { setMine(m); setEditing(false); }} onClose={() => setEditing(false)} lead={can(me.role, "site.configure")} teamCount={team.length} />}
    </section>
  );
}

function EditSheet({ mine, onSave, onClose, lead, teamCount }: { mine: Mine; onSave(m: Mine): void; onClose(): void; lead: boolean; teamCount: number }) {
  const [internal, setInternal] = useState(mine.internal);
  const [external, setExternal] = useState(mine.external);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("https://");
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    const parsed = SiteLink.safeParse({ title, url });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Prüfen"); return; }
    if (external.length >= 12) { setError("Höchstens 12 eigene Links"); return; }
    setExternal([...external, parsed.data]); setTitle(""); setUrl("https://"); setError(null);
  };
  const toggle = (k: string) => setInternal(internal.includes(k) ? internal.filter((x) => x !== k) : [...internal, k]);
  return (
    <Sheet title="Schnellzugriff anpassen" onClose={onClose}
      footer={<div className="flex gap-2"><Button variant="primary" onClick={() => onSave({ internal, external })}>Übernehmen</Button><Button variant="quiet" onClick={onClose}>Abbrechen</Button></div>}>
      <p className="text-[13.5px] font-semibold text-muted">In a—real</p>
      <ul className="mt-2 grid grid-cols-2 gap-1">
        {INTERNAL.map((i) => {
          const on = internal.includes(i.key);
          return (
            <li key={i.key}>
              <button type="button" role="switch" aria-checked={on} onClick={() => toggle(i.key)}
                className={cx("flex min-h-12 w-full items-center gap-2 rounded-md border px-3 text-left text-[14.5px]", on ? "border-primary bg-selected font-semibold" : "border-line text-muted hover:text-ink")}>
                <span className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-sm border", on ? "border-primary bg-primary text-on-primary" : "border-control")}>{on && <Icon name="check" size={16} />}</span>
                <span className="truncate">{i.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 text-[13.5px] font-semibold text-muted">Eigene Links</p>
      <p className="mt-1 text-[12.5px] text-muted">Für dich, auf diesem Gerät. {lead ? "Links fürs ganze Team pflegst du unter Areal verwalten." : teamCount ? "Die Links mit «Team» pflegt die Leitung." : ""}</p>
      {external.length > 0 && (
        <ul className="mt-2 border-t border-line">
          {external.map((l, i) => (
            <li key={`${l.url}-${i}`} className="flex items-center gap-3 border-b border-line py-1.5">
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{l.title}</span><span className="block truncate font-mono text-[11.5px] text-muted">{host(l.url)}</span></span>
              <button type="button" onClick={() => setExternal(external.filter((_, k) => k !== i))} aria-label={`${l.title} entfernen`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={20} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 grid gap-x-3 sm:grid-cols-[1fr_1.4fr]">
        <Field label="Name"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Heizung" maxLength={40} /></Field>
        <Field label="Adresse" error={error}><input className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" spellCheck={false} aria-invalid={!!error} /></Field>
      </div>
      <Button onClick={add} disabled={!title.trim() || url.trim().length < 12}><Icon name="plus" size={20} />Link hinzufügen</Button>
      {lead && <p className="mt-6 text-[13.5px]"><Link href="/areal/verwalten#absprunge" className="font-semibold underline underline-offset-4">Links fürs Team verwalten</Link></p>}
    </Sheet>
  );
}
