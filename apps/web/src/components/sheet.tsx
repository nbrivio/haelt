"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./ui";

/**
 * Blatt für kurze Aufgaben: von unten auf dem Handy (Daumen), oben zentriert ab Tablet.
 * Schliesst mit Esc, Tipp daneben oder «Schliessen». Fokus geht ins Blatt.
 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose(): void; children: ReactNode; footer?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("[data-autofocus], button, input, textarea")?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); prev?.focus?.(); };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[5000] flex items-end justify-center bg-[#0A2724]/40 backdrop-blur-[2px] motion-safe:animate-[ar-fade_160ms_ease-out] sm:items-start sm:pt-[8vh]" onMouseDown={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[20px] border border-line bg-surface shadow-[0_24px_60px_rgb(22_27_25/0.35)] motion-safe:animate-[ar-rise_200ms_cubic-bezier(0.2,0,0,1)] sm:rounded-lg">
        <div className="flex min-h-14 items-center gap-3 border-b border-line pl-5 pr-2">
          <h2 className="flex-1 text-[16px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Schliessen" className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-selected hover:text-ink"><Icon name="close" size={20} /></button>
        </div>
        <div className="overflow-auto overscroll-contain p-3">{children}</div>
        {footer && <div className="border-t border-line p-3 pb-[max(env(safe-area-inset-bottom),12px)]">{footer}</div>}
        {!footer && <div className="pb-[max(env(safe-area-inset-bottom),4px)]" />}
      </div>
    </div>,
    document.body,
  );
}
