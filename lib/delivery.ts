import type { SiteSettings } from "@/lib/site-types";

/**
 * "Arrives by" dates (shoppers stall when they only see a shipping speed —
 * Baymard). Worked out from the owner's own numbers in /admin/settings:
 * days to approve the design + production days + courier days. Always the
 * cautious end, so we under-promise and over-deliver.
 */
type Timing = Pick<SiteSettings, "designDays" | "productionDaysMin" | "productionDaysMax" | "deliveryDaysMin" | "deliveryDaysMax">;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in India, as a UTC-midnight Date (so day maths is exact). */
export function indiaToday(now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

export type ArrivalWindow = { minDays: number; maxDays: number; from: Date; to: Date };

export function arrivalWindow(s: Timing, now = new Date()): ArrivalWindow | null {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : NaN);
  const design = n(s.designDays);
  const pMin = n(s.productionDaysMin);
  const pMax = n(s.productionDaysMax);
  const dMin = n(s.deliveryDaysMin);
  const dMax = n(s.deliveryDaysMax);
  if ([design, pMin, pMax, dMin, dMax].some(Number.isNaN) || pMax === 0 || pMax < pMin || dMax < dMin) return null;
  const minDays = design + pMin + dMin;
  const maxDays = design + pMax + dMax;
  const today = indiaToday(now);
  return { minDays, maxDays, from: addDays(today, minDays), to: addDays(today, maxDays) };
}

/** "Sat, 18 Oct" */
export function formatDay(d: Date): string {
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** For "Need it by?": is that date before our earliest promise? */
export function needByIsTight(needBy: string, window: ArrivalWindow | null): boolean {
  if (!window || !/^\d{4}-\d{2}-\d{2}$/.test(needBy)) return false;
  return needBy < isoDay(window.to);
}
