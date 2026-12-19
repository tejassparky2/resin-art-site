import type { OrderStatus } from "@/lib/db/schema";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  new: "Order received",
  awaiting_payment: "Awaiting payment",
  paid: "Paid",
  in_production: "In production",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

/** Sparky3D Craft Co: the flat refund/processing charge in its refund policy. */
export const REFUND_CHARGE_INR = 1499;

/** Yours3D (owner, 19 Dec 2026: "70%"): cancelled before printing starts, 70% of what was paid comes back; nothing once printing has started. */
export const REFUND_PERCENT = 70;

/** The refund the policy gives on a paid amount (the admin can still type another figure). */
export function policyRefund(paidInr: number, sparky: boolean): number {
  return sparky ? Math.max(0, paidInr - REFUND_CHARGE_INR) : Math.round((paidInr * REFUND_PERCENT) / 100);
}

type Valued = { priceInr: number | null; items: { unitPriceInr: number; qty: number }[] | null; refundedInr?: number | null };

/** What the customer paid for an order (before any refund). */
export const grossValue = (o: Valued) => o.priceInr ?? (o.items ?? []).reduce((s, i) => s + i.unitPriceInr * i.qty, 0);

/** What the business kept: the paid amount minus any refund. Used by every revenue figure. */
export const netValue = (o: Valued) => Math.max(0, grossValue(o) - (o.refundedInr ?? 0));

/** Refunded orders keep their payment date (the kept charge is still revenue) but don't count as sales. */
export const isRefunded = (o: { status: string }) => o.status === "refunded";
