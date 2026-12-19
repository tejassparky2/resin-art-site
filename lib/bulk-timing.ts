import { addDays, indiaToday } from "@/lib/delivery";

/**
 * Corporate and bulk figurine timing (owner, 7 Dec 2026, corrected the same
 * evening): orders of up to 39 figurines follow the normal delivery settings
 * (7–10 days in total, as for one piece). Orders of 40 or more pieces take
 * about 18–20 days to ship after the customer approves all the designs, then
 * go by courier. The old wording "at any quantity / whatever the quantity" is
 * no longer used. Not for keychains or piggy banks: the owner hasn't given
 * their bulk timing, so their copy is unchanged.
 */
export const BULK_SHIP_DAYS = { min: 18, max: 20 } as const;
/** From this many figurines in one order, the longer timing applies. */
export const BULK_LONG_MIN_QTY = 40;

type Window = { minDays: number; maxDays: number } | null;

/** "18–20 days" */
export const bulkShipDays = () => `${BULK_SHIP_DAYS.min}–${BULK_SHIP_DAYS.max} days`;

/** True when an order of `qty` figurines follows the 40+ timing rather than the normal one. */
export function usesLongBulkTiming(qty: number): boolean {
  return Number.isFinite(qty) && qty >= BULK_LONG_MIN_QTY;
}

/** "40 or more pieces: about 18–20 days after all the designs are approved." */
export function bulkLongLine(): string {
  return `${BULK_LONG_MIN_QTY} or more pieces: about ${bulkShipDays()} to ship after all the designs are approved.`;
}

/** The corporate / bulk timing in two parts: up to 39 pieces from the delivery settings, then the 40+ line. */
export function bulkTimingLine(window: Window): string {
  const normal = window
    ? `Up to ${BULK_LONG_MIN_QTY - 1} figurines arrive within ${window.minDays}–${window.maxDays} days in total, often sooner, the same as a single piece.`
    : `Up to ${BULK_LONG_MIN_QTY - 1} figurines follow the same delivery time as a single piece.`;
  return `${normal} ${bulkLongLine()}`;
}

/**
 * The last day to approve every design so an order of 40 or more figurines
 * reaches the date: the slowest ship time plus the slowest courier time from
 * the delivery settings. Null without courier days.
 */
export function bulkApproveBy(date: Date, courierMaxDays: number | null | undefined): Date | null {
  if (typeof courierMaxDays !== "number" || !Number.isFinite(courierMaxDays) || courierMaxDays < 0) return null;
  return addDays(date, -(BULK_SHIP_DAYS.max + Math.floor(courierMaxDays)));
}

/** Days from today (India) until `d`; negative once it has passed. */
export function daysUntil(d: Date, now = new Date()): number {
  return Math.round((d.getTime() - indiaToday(now).getTime()) / 86_400_000);
}
