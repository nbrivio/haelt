"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./ui";

/**
 * Blatt für kurze Aufgaben: von unten auf dem Handy (Daumen), oben zentriert ab Tablet.
 * Schliesst mit Esc, Tipp daneben oder «Schliessen». Fokus geht ins Blatt.
 * Öffnen und Schliessen sind dieselbe Bewegung, rückwärts (ADR 0032); der Hintergrund scrollt nicht mit.
 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose(): void; children: ReactNode; footer?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const close = useCallback(() => {
    if (leaving) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { onClose(); return; }
    setLeaving(true);
    window.setTimeout(onClose, 170);
  }, [leaving, onClose]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("[data-autofocus], button, input, textarea")?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; prev?.focus?.(); };
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [close]);
  return createPortal(
    <div className="fixed inset-0 z-[5000] flex items-end justify-center bg-[#0A2724]/40 backdrop-blur-[2px] sm:items-start sm:pt-[8vh]" style={{ animation: leaving ? "ar-out 170ms var(--ar-easing) forwards" : "ar-fade 180ms var(--ar-easing) both" }} onMouseDown={close}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[20px] border border-line bg-surface shadow-[0_24px_60px_rgb(22_27_25/0.35)] sm:rounded-lg" style={{ animation: leaving ? "ar-sheet-out 170ms var(--ar-easing) forwards" : "ar-sheet-in 240ms var(--ar-easing) both" }}>
        <div className="flex min-h-14 items-center gap-3 border-b border-line pl-5 pr-2">
          <h2 className="flex-1 text-[16px] font-semibold">{title}</h2>
          <button type="button" onClick={close} aria-label="Schliessen" className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={20} /></button>
        </div>
        <div className="overflow-auto overscroll-contain p-3">{children}</div>
        {footer && <div className="border-t border-line p-3 pb-[max(env(safe-area-inset-bottom),12px)]">{footer}</div>}
        {!footer && <div className="pb-[max(env(safe-area-inset-bottom),4px)]" />}
      </div>
    </div>,
    document.body,
  );
}
