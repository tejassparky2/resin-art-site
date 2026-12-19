import { z } from "zod";
import type { OrderShipping } from "@/lib/db/schema";
import { checkoutSchema } from "@/lib/shop";
import { normalizePhone } from "@/lib/utils";

/**
 * Payment-link orders (made in Admin for a WhatsApp deal) start with only a
 * name and a number. Their pay page asks for the same details as the cart
 * checkout before the payment opens (owner, 17 Dec 2026), checked by the same
 * rules.
 */
const detailsSchema = z.object({
  shipping: checkoutSchema.shape.shipping,
  consent: checkoutSchema.shape.consent,
  marketing: checkoutSchema.shape.marketing,
  needBy: checkoutSchema.shape.needBy,
});

/** Longest text on a base, as in the cart and the studio. */
export const MAX_BASE_TEXT = 40;

/** Text for the base: one line, at most MAX_BASE_TEXT characters, or null when empty. */
export function cleanBaseText(raw: unknown): string | null {
  return typeof raw === "string" ? [...raw.replace(/\s+/g, " ").trim()].slice(0, MAX_BASE_TEXT).join("").trim() || null : null;
}

type PayOrder = { source: string; shipping: OrderShipping | null; paidAt: Date | null; status: string };

/** Does the pay page still have to ask where to deliver? Cart and studio orders already have an address. */
export function needsPayDetails(order: PayOrder): boolean {
  return order.source === "custom" && !order.shipping;
}

/** Details can be changed until the order is paid; a paid order can only fill in missing ones. */
export function canSavePayDetails(order: PayOrder): boolean {
  if (order.source !== "custom" || order.status === "cancelled" || order.status === "refunded") return false;
  return !order.paidAt || !order.shipping;
}

/** Today's date in India (YYYY-MM-DD), the earliest "need it by" day. */
export function todayInIndia(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export function parsePayDetails(raw: unknown, today = todayInIndia()): { ok: true; shipping: OrderShipping } | { ok: false; error: string } {
  const parsed = detailsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your details." };
  const { shipping, marketing, needBy } = parsed.data;
  const phone = normalizePhone(shipping.phone);
  if (!phone) return { ok: false, error: "Enter a valid 10-digit WhatsApp number." };
  return { ok: true, shipping: { ...shipping, phone, marketing: marketing === true, ...(needBy && needBy >= today ? { needBy } : {}) } };
}
