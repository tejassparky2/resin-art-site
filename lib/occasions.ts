import { addDays, type ArrivalWindow, formatDay, indiaToday, isoDay } from "@/lib/delivery";

/**
 * Gifting dates that drive the "order by" lines. The order-by date is worked
 * out from the owner's own delivery numbers (lib/delivery.ts) plus a couple
 * of days for the customer to approve the design — never typed in by hand,
 * so it can't go stale the way a hand-written banner does.
 */
export type Occasion = {
  slug: string;
  name: string;
  /** Month (1–12) and day; the next occurrence from today is used. */
  month: number;
  day: number;
  /** Moving dates (audit 19 Dec 2026: fixed days went wrong the next year). The nth Sunday of `month` (Mother's Day, Father's Day). */
  nthSunday?: number;
  /** Lunar festivals: the date per year ("YYYY-MM-DD"). A year not listed is skipped rather than guessed. */
  byYear?: Record<number, string>;
  /** Page to send people to. */
  href: string;
};

export const OCCASIONS: Occasion[] = [
  { slug: "christmas", name: "Christmas", month: 12, day: 25, href: "/gifts/christmas" },
  { slug: "new-year", name: "New Year", month: 1, day: 1, href: "/gifts/new-year" },
  { slug: "valentines", name: "Valentine's Day", month: 2, day: 14, href: "/gifts/valentines" },
  // Second Sunday of May and third Sunday of June, as celebrated in India.
  { slug: "mothers-day", name: "Mother's Day", month: 5, day: 10, nthSunday: 2, href: "/gifts/for-parents" },
  { slug: "fathers-day", name: "Father's Day", month: 6, day: 21, nthSunday: 3, href: "/gifts/for-parents" },
  // Shravan Purnima: add each new year's date here; until then the year is skipped.
  { slug: "raksha-bandhan", name: "Raksha Bandhan", month: 8, day: 28, byYear: { 2026: "2026-08-28", 2027: "2027-08-17" }, href: "/gifts/birthday" },
];

/** Days a customer typically takes to look at the preview and say yes. */
const APPROVAL_BUFFER_DAYS = 2;

export type OccasionPlan = Occasion & {
  /** The occasion's next date (UTC-midnight). */
  date: Date;
  /** Last safe day to order so it arrives before the date. */
  orderBy: Date;
  daysLeft: number;
};

/** The occasion's date in one year, or null when that year's date isn't known. */
function dateIn(o: Occasion, y: number): Date | null {
  if (o.byYear) {
    const d = o.byYear[y];
    return d ? new Date(`${d}T00:00:00Z`) : null;
  }
  if (o.nthSunday) {
    const first = new Date(Date.UTC(y, o.month - 1, 1));
    const toSunday = (7 - first.getUTCDay()) % 7;
    return new Date(Date.UTC(y, o.month - 1, 1 + toSunday + 7 * (o.nthSunday - 1)));
  }
  return new Date(Date.UTC(y, o.month - 1, o.day));
}

/** Next date for an occasion, on or after today (null when neither this year's nor next year's date is known). */
function nextDate(o: Occasion, today: Date): Date | null {
  const y = today.getUTCFullYear();
  const thisYear = dateIn(o, y);
  if (thisYear && thisYear >= today) return thisYear;
  return dateIn(o, y + 1);
}

export function occasionPlan(o: Occasion, window: ArrivalWindow, now = new Date()): OccasionPlan {
  const today = indiaToday(now);
  // A lunar date not yet listed falls back to the typical day; upcomingOccasions() never shows such a year.
  const y = today.getUTCFullYear();
  const typical = new Date(Date.UTC(y, o.month - 1, o.day));
  const date = nextDate(o, today) ?? (typical >= today ? typical : new Date(Date.UTC(y + 1, o.month - 1, o.day)));
  const orderBy = addDays(date, -(window.maxDays + APPROVAL_BUFFER_DAYS));
  const daysLeft = Math.round((orderBy.getTime() - today.getTime()) / 86_400_000);
  return { ...o, date, orderBy, daysLeft };
}

/**
 * Occasions whose order-by date is still ahead, soonest first, limited to the
 * next `horizonDays`. Used for the announcement bar and gift pages.
 */
export function upcomingOccasions(window: ArrivalWindow | null, now = new Date(), horizonDays = 75): OccasionPlan[] {
  if (!window) return [];
  const today = indiaToday(now);
  return OCCASIONS.filter((o) => nextDate(o, today) !== null)
    .map((o) => occasionPlan(o, window, now))
    .filter((p) => p.daysLeft >= 0 && p.daysLeft <= horizonDays)
    .sort((a, b) => a.orderBy.getTime() - b.orderBy.getTime());
}

/** "Christmas gifts: order by Sun, 7 Dec for delivery across India" */
export function occasionBanner(p: OccasionPlan): string {
  return `${p.name} gifts: order by ${formatDay(p.orderBy)} for delivery across India`;
}

/**
 * For a customer's own date (a wedding, a party): how many days ahead to
 * order, and the first event date an order placed today is safe for. Same
 * maths as the occasions above: the slowest delivery plus the approval days.
 */
export function ownDatePlan(window: ArrivalWindow | null, now = new Date()): { daysAhead: number; safeFrom: Date } | null {
  if (!window) return null;
  const daysAhead = window.maxDays + APPROVAL_BUFFER_DAYS;
  return { daysAhead, safeFrom: addDays(indiaToday(now), daysAhead) };
}

export function occasionBySlug(slug: string): Occasion | undefined {
  return OCCASIONS.find((o) => o.slug === slug);
}

/**
 * Occasions that get an "order by" line on the studio's first screen and on product pages.
 * Valentine's added 7 Dec 2026 (owner: "focus more on Christmas, New Year and Valentine"):
 * it shows once the New Year cut-off has passed and Valentine's is within the horizon.
 */
export const SEASONAL_SLUGS = ["christmas", "new-year", "valentines"];

/**
 * One occasion's plan while its order-by date is still ahead (today counts),
 * else null: after the cut-off the line simply disappears, and it stays away
 * until the next occurrence is within `horizonDays`.
 */
export function liveOrderBy(slug: string | undefined, window: ArrivalWindow | null, now = new Date(), horizonDays = 75): OccasionPlan | null {
  if (!slug) return null;
  return upcomingOccasions(window, now, horizonDays).find((p) => p.slug === slug) ?? null;
}

/** The next Christmas / New Year cut-off that can still be met, soonest first, or null. */
export function seasonalOrderBy(window: ArrivalWindow | null, now = new Date(), horizonDays = 45): OccasionPlan | null {
  return upcomingOccasions(window, now, horizonDays).find((p) => SEASONAL_SLUGS.includes(p.slug)) ?? null;
}

/** "Order by Sun, 13 Dec for delivery before Christmas" */
export function orderByLine(p: OccasionPlan): string {
  return `Order by ${formatDay(p.orderBy)} for delivery before ${p.name}`;
}

/** The studio's and product pages' line: the Christmas / New Year cut-off while it can be met, then null. */
export function seasonalOrderByLine(window: ArrivalWindow | null, now = new Date()): string | null {
  const plan = seasonalOrderBy(window, now);
  return plan ? orderByLine(plan) : null;
}

export { formatDay, isoDay };
