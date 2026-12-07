"use client";
import Link from "next/link";
import { cx, Icon, type IconName } from "@/components/ui";

/**
 * Aktion im Seitenkopf als reines Zeichen (ADR 0039): a—real ist ein Werkzeug für Leute, die es täglich brauchen;
 * der Kopf bleibt schmal und der Platz gehört dem Inhalt. Jede Aktion hat einen Namen für Bildschirmleser
 * und zeigt ihn am Desktop beim Überfahren oder mit der Tastatur. «+» heisst überall «erfassen».
 */
type Tone = "primary" | "quiet" | "lime" | "stage";
const tones: Record<Tone, string> = {
  primary: "bg-primary text-on-primary hover:bg-[color-mix(in_srgb,var(--ar-ui-primary)_88%,var(--ar-ui-on-primary))]",
  quiet: "border border-control text-ink hover:bg-selected",
  // Lime nur, solange im Kopf kein «Melden» in Lime steht: ab Tablet trägt der Kopf die eine Hauptaktion (System 2.1)
  lime: "bg-lime text-on-lime hover:bg-lime-hover md:border md:border-stage-line md:bg-transparent md:text-lime md:hover:bg-stage-2",
  stage: "border border-stage-line text-stage-text hover:bg-stage-2",
};
const base = "group relative inline-grid h-12 w-12 shrink-0 place-items-center rounded-full transition-[background-color,transform] duration-120 ease-[var(--ar-easing)] active:scale-90";
const Tip = ({ label }: { label: string }) => (
  <span aria-hidden className="pointer-events-none absolute right-0 top-[calc(100%+8px)] z-30 translate-y-[-4px] whitespace-nowrap rounded-md bg-stage px-2.5 py-1.5 text-meta font-semibold text-stage-text opacity-0 transition-[opacity,transform] duration-120 ease-[var(--ar-easing)] group-focus-visible:translate-y-0 group-focus-visible:opacity-100 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:delay-300">{label}</span>
);

export function Action({ icon, label, href, onClick, tone = "primary", className }: { icon: IconName; label: string; href?: string; onClick?(): void; tone?: Tone; className?: string }) {
  const cls = cx(base, tones[tone], className);
  const inner = <><Icon name={icon} size={22} /><Tip label={label} /></>;
  return href
    ? <Link href={href} aria-label={label} className={cls}>{inner}</Link>
    : <button type="button" aria-label={label} onClick={onClick} className={cls}>{inner}</button>;
}
