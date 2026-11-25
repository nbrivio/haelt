"use client";
import type { CSSProperties } from "react";
import { cx, Icon } from "@/components/ui";

/** Drehen und Zoomen der Bühne. Alle Gesten haben einen Knopf als Alternative. */
export function StageControls({ onRotate, onZoom, onReset, className, style }: {
  onRotate(deg: number): void; onZoom(f: number): void; onReset(): void; className?: string; style?: CSSProperties;
}) {
  const b = "grid h-11 w-11 place-items-center text-ink transition-colors duration-[120ms] hover:bg-selected";
  return (
    <div className={cx("z-[3000] flex flex-col overflow-hidden rounded-md border border-line bg-surface/95 shadow-[0_6px_18px_rgb(22_27_25/0.12)] backdrop-blur", className)} style={style}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={b} aria-label="Hineinzoomen" onClick={() => onZoom(1.2)}><Icon name="plus" size={20} /></button>
      <button type="button" className={cx(b, "border-t border-line")} aria-label="Herauszoomen" onClick={() => onZoom(1 / 1.2)}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d="M5 12H19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
      <button type="button" className={cx(b, "border-t border-line")} aria-label="Nach links drehen" onClick={() => onRotate(-45)}><Icon name="sync" size={20} className="-scale-x-100" /></button>
      <button type="button" className={cx(b, "border-t border-line")} aria-label="Nach rechts drehen" onClick={() => onRotate(45)}><Icon name="sync" size={20} /></button>
      <button type="button" className={cx(b, "border-t border-line text-[12px] font-semibold")} aria-label="Ansicht zurücksetzen" onClick={onReset}>1:1</button>
    </div>
  );
}
