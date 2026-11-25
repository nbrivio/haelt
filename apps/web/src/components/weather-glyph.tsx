import type { Sky } from "@a-real/data";

/**
 * Wetterzeichen im Stil der a—real-Icons (24 × 24, Strich 1.8, runde Enden, currentColor).
 * Das Brand Kit hat keine Wettericons; diese erweitern das System nach seinen Regeln.
 */
export function WeatherGlyph({ sky, night, size = 24, className }: { sky: Sky; night?: boolean; size?: number; className?: string }) {
  const sun = night
    ? <path d="M15.5 4.5A6.5 6.5 0 1 0 19.5 14 5.2 5.2 0 0 1 15.5 4.5Z" />
    : <><circle cx="12" cy="12" r="4" /><path d="M12 2.5V4.5M12 19.5V21.5M2.5 12H4.5M19.5 12H21.5M5.3 5.3L6.7 6.7M17.3 17.3L18.7 18.7M5.3 18.7L6.7 17.3M17.3 6.7L18.7 5.3" /></>;
  const cloud = (y = 0) => <path d={`M7 ${18 + y}H17.5A3.5 3.5 0 0 0 17.5 ${11 + y}A5 5 0 0 0 8 ${10 + y}A4 4 0 0 0 7 ${18 + y}Z`} />;
  const body: Record<Sky, React.ReactNode> = {
    clear: sun,
    partly: <><path d={night ? "M9 3.5A4.5 4.5 0 1 0 13.5 9 3.6 3.6 0 0 1 9 3.5Z" : "M8 3V4.2M3 8H4.2M4.5 4.5L5.3 5.3M11.5 4.5L10.7 5.3M5.5 10.6A3 3 0 1 1 10.6 6.9"} />{cloud(1)}</>,
    cloudy: cloud(-1),
    fog: <>{cloud(-6)}<path d="M4 16H12M15 16H20M7 20H17" /></>,
    drizzle: <>{cloud(-4)}<path d="M9 18V19M13 18V19M17 18V19" /></>,
    rain: <>{cloud(-4)}<path d="M9 17L8 20M13 17L12 20M17 17L16 20" /></>,
    showers: <>{cloud(-4)}<path d="M9 17L8 20M15 17L14 20" /></>,
    snow: <>{cloud(-4)}<path d="M9 18.5H9.01M12.5 20.5H12.51M16 18.5H16.01M10.5 21.5H10.51M14.5 22H14.51" strokeWidth="2.6" /></>,
    thunder: <>{cloud(-4)}<path d="M13 15L11 18.5H14L12 22" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className}>
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{body[sky]}</g>
    </svg>
  );
}
