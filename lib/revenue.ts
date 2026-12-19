/**
 * Paid revenue per day, week and month for the dashboard chart (owner, 8 Nov
 * 2026: "add daily weekly monthly revenue graph"). Everything is India time.
 * Bucket keys are IST wall-clock midnights written as UTC epochs, so format
 * them with timeZone "UTC" (the same convention as admin → Analytics).
 */

const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY = 86_400_000;

export type RevenuePoint = { t: number; v: number; orders: number };
export type RevenueSeries = { day: RevenuePoint[]; week: RevenuePoint[]; month: RevenuePoint[] };

/** 30 days, 12 weeks (Monday to Sunday), 12 months. */
export const REVENUE_SPAN = { day: 30, week: 12, month: 12 } as const;

const istDay = (ms: number) => Math.floor((ms + IST_MS) / DAY) * DAY;
const weekStart = (day: number) => day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
const monthStart = (day: number) => {
  const d = new Date(day);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
};

/** The oldest instant the chart needs: the 1st of the month 11 months back, IST. */
export function revenueSince(now = Date.now()): Date {
  const d = new Date(istDay(now));
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (REVENUE_SPAN.month - 1), 1) - IST_MS);
}

/** `sale: false` = a refunded order: its kept charge counts in the money, not in the order count. */
export function revenueBuckets(paid: { paidAt: Date; value: number; sale?: boolean }[], now = Date.now()): RevenueSeries {
  const today = istDay(now);
  const thisWeek = weekStart(today);
  const td = new Date(today);
  const days = Array.from({ length: REVENUE_SPAN.day }, (_, i) => today - (REVENUE_SPAN.day - 1 - i) * DAY);
  const weeks = Array.from({ length: REVENUE_SPAN.week }, (_, i) => thisWeek - (REVENUE_SPAN.week - 1 - i) * 7 * DAY);
  const months = Array.from({ length: REVENUE_SPAN.month }, (_, i) => Date.UTC(td.getUTCFullYear(), td.getUTCMonth() - (REVENUE_SPAN.month - 1 - i), 1));
  const tally = (keys: number[], keyOf: (day: number) => number): RevenuePoint[] => {
    const m = new Map(keys.map((k) => [k, { t: k, v: 0, orders: 0 }]));
    for (const o of paid) {
      const p = m.get(keyOf(istDay(o.paidAt.getTime())));
      if (p) {
        p.v += o.value;
        if (o.sale !== false) p.orders += 1;
      }
    }
    return keys.map((k) => m.get(k)!);
  };
  return { day: tally(days, (d) => d), week: tally(weeks, weekStart), month: tally(months, monthStart) };
}
