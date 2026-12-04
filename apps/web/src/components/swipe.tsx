"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./ui";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/**
 * Nach links wischen zum Löschen, wie in iOS (ADR 0033).
 * Kurz wischen öffnet die rote Taste, weit wischen löscht direkt. Senkrechtes Scrollen bleibt frei:
 * erst wenn die Bewegung klar waagrecht ist, gehört sie der Zeile. Tastatur: Entf auf der Zeile öffnet die Taste.
 * Ohne onDelete ist die Zeile eine gewöhnliche Zeile.
 */
export function SwipeRow({ children, onDelete, label = "Löschen", className }: { children: ReactNode; onDelete?: () => void; label?: string; className?: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const [w, setW] = useState(400);
  const start = useRef<{ x: number; y: number; base: number; axis: "x" | "y" | null; w: number } | null>(null);
  const crossed = useRef(false);
  const dragged = useRef(false);
  const OPEN = 88;

  const close = useCallback(() => setX(0), []);
  useEffect(() => {
    if (x === 0) return;
    // Tipp irgendwo anders schliesst die offene Zeile
    const away = (e: PointerEvent) => { if (!row.current?.contains(e.target as Node)) close(); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [x, close]);

  if (!onDelete) return <div className={className}>{children}</div>;

  const fire = () => {
    setX(-w - 40);
    window.setTimeout(onDelete, 160);
  };
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const width = row.current?.offsetWidth ?? 400;
    setW(width);
    start.current = { x: e.clientX, y: e.clientY, base: x, axis: null, w: width };
    crossed.current = false;
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (s.axis === "x") { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setDrag(true); }
    }
    if (s.axis !== "x") return;
    // Nach rechts nur mit Widerstand, nach links frei
    const nx = Math.min(24, s.base + dx) - (s.base + dx > 0 ? (s.base + dx) * 0.7 : 0);
    setX(Math.min(0, nx));
    const far = -nx > s.w * 0.55;
    if (far !== crossed.current) { crossed.current = far; if (far && "vibrate" in navigator) navigator.vibrate?.(8); }
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    setDrag(false);
    if (!s || s.axis !== "x") return;
    // Der Klick nach dem Wischen darf die Zeile nicht öffnen
    dragged.current = true;
    window.setTimeout(() => { dragged.current = false; }, 0);
    if (crossed.current) fire();
    else setX(x < -OPEN / 2 ? -OPEN : 0);
  };
  const open = x < 0;
  const far = -x > w * 0.55;
  return (
    <div ref={row} className={cx("relative overflow-hidden", className)}
      onKeyDown={(e) => { if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); setX(-OPEN); } if (e.key === "Escape") close(); }}>
      <button type="button" tabIndex={open ? 0 : -1} aria-hidden={!open} onClick={fire}
        className="absolute inset-y-0 right-0 flex items-center justify-end bg-danger pr-5 text-[13.5px] font-semibold text-white"
        style={{ width: Math.max(OPEN, -x) }}>
        <span className={cx("flex flex-col items-center gap-1 transition-transform duration-[160ms]", far && "-translate-x-2 scale-110")}><Icon name="trash" size={20} />{label}</span>
      </button>
      <div className={cx("relative touch-pan-y", !drag && "transition-transform duration-[260ms] ease-[var(--ar-easing)]")}
        style={{ transform: `translateX(${x}px)` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClickCapture={(e) => { if (dragged.current || open) { e.preventDefault(); e.stopPropagation(); if (open && !dragged.current) close(); } }}>
        {children}
      </div>
    </div>
  );
}
