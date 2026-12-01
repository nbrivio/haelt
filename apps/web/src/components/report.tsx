"use client";
import { monthKey, monthReport, type MonthReport } from "@a-real/domain";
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

export const thisMonth = () => monthKey(new Date());
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return monthKey(new Date(y, m - 1 + by, 1));
}
export const validMonth = (m: string | null) => (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : thisMonth());
