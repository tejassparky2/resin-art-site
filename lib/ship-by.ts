import type { OrderStatus } from "@/lib/db/schema";

/**
 * "Ship by" dates on orders (owner, 17 Dec 2026: "add ship by so i select date
 * and track it"). The owner's own plan: customers don't see it.
 */

/** Paid but not sent yet: these are what "To ship" tracks. */
export const isToShip = (status: OrderStatus) => status === "paid" || status === "in_production";
/** A date can be set until the order has shipped or was called off. */
export const canPlanShipping = (status: OrderStatus) => isToShip(status) || status === "new" || status === "awaiting_payment";

/** A real calendar day in this century's 20s–30s ("2026-12-20"), or null. Half-typed years don't count. */
export function cleanShipBy(raw: unknown): string | null {
  if (typeof raw !== "string" || !/^20[23]\d-\d\d-\d\d$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw ? raw : null;
}

/** Whole days from today to the date (negative = past). Both YYYY-MM-DD. */
export const daysUntil = (day: string, today: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

/** Owner, 17 Dec 2026: "default will be 7 days", he changes it when needed. */
export const DEFAULT_SHIP_DAYS = 7;
type Ordered = { createdAt: Date | string; paidAt: Date | string | null };

/** 7 days after the order was paid (India date); after it was made while it's unpaid. */
export function defaultShipBy(o: Ordered): string {
  return new Date(new Date(o.paidAt ?? o.createdAt).getTime() + 5.5 * 3_600_000 + DEFAULT_SHIP_DAYS * 86_400_000).toISOString().slice(0, 10);
}
/** The date the owner picked, else the default. */
export const shipByOf = (o: Ordered & { shipBy: string | null }) => o.shipBy ?? defaultShipBy(o);

export type ShipByNote = { text: string; tone: "danger" | "sun" | "mint" };

export function shipByNote(shipBy: string, today: string): ShipByNote {
  const n = daysUntil(shipBy, today);
  if (n < 0) return { text: `${-n} day${n === -1 ? "" : "s"} late`, tone: "danger" };
  if (n === 0) return { text: "Ship today", tone: "sun" };
  if (n === 1) return { text: "Ship tomorrow", tone: "sun" };
  return { text: `${n} days left`, tone: "mint" };
}

type Plan = { status: OrderStatus; shipBy: string | null; createdAt: Date | string };

/** Soonest date first; orders without a date after them, oldest first. */
export function byShipDate(a: Plan, b: Plan): number {
  if (a.shipBy && b.shipBy && a.shipBy !== b.shipBy) return a.shipBy < b.shipBy ? -1 : 1;
  if (Boolean(a.shipBy) !== Boolean(b.shipBy)) return a.shipBy ? -1 : 1;
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

export function shipCounts(orders: Plan[], today: string): { total: number; late: number; soon: number } {
  const open = orders.filter((o) => isToShip(o.status));
  const days = open.map((o) => (o.shipBy ? daysUntil(o.shipBy, today) : null));
  return {
    total: open.length,
    late: days.filter((d) => d !== null && d < 0).length,
    soon: days.filter((d) => d === 0 || d === 1).length,
  };
}
