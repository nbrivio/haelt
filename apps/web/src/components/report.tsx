"use client";
import { monthKey, monthReport, monthTrend, type MonthReport, type ReportDay, type TrendMonth } from "@a-real/domain";
import { useData } from "@/lib/app";

/** Daten des Monats: eine Abfrage für Auswertung, Rapport und Winterdienst-Nachweis. */
export function useReport(month: string): MonthReport | undefined {
  return useData(async (r) => {
    const [orders, events, issues, locations, assets, plans, runs, stock, movements] = await Promise.all([
      r.orders(), r.orderEvents(), r.issues(), r.locations(), r.assets(), r.controlPlans(), r.controlRuns(), r.stockItems(), r.stockMovements(),
    ]);
    return monthReport({ orders, events, issues, locations, assets, plans, runs, stock, movements }, month);
  }, [month]);
}

/** Bericht am Bildschirm: der Monat und die fünf davor zum Vergleich. Beim Monatswechsel bleibt der alte Stand stehen, bis der neue da ist. */
export function useDashboard(month: string): { report: MonthReport; before: ReportDay[]; trend: TrendMonth[]; month: string } | undefined {
  return useData(async (r) => {
    const [orders, events, issues, locations, assets, plans, runs, stock, movements] = await Promise.all([
      r.orders(), r.orderEvents(), r.issues(), r.locations(), r.assets(), r.controlPlans(), r.controlRuns(), r.stockItems(), r.stockMovements(),
    ]);
    const input = { orders, events, issues, locations, assets, plans, runs, stock, movements };
    return { report: monthReport(input, month), before: monthReport(input, shiftMonth(month, -1)).days, trend: monthTrend(input, month), month };
  }, [month]);
}

export const thisMonth = () => monthKey(new Date());
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return monthKey(new Date(y, m - 1 + by, 1));
}
export const validMonth = (m: string | null) => (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : thisMonth());
