/**
 * Paid orders sent back to Google Ads by click id (owner, 28 Nov 2026: "it
 * should record purchase"). Google Ads showed 0 purchases while two paid
 * orders came from Google ad clicks: customers pay later on WhatsApp, by
 * payment link or in another browser, so Google Analytics loses the ad. The
 * Google Ads script (lib/google-ads-script.ts) reads these rows from
 * /api/ad-spend/purchases and uploads them to the conversion action below.
 * Only the click id, time, value and order number leave the site.
 */

/** The upload conversion action created in Google Ads on 28 Nov 2026 (Import from clicks, Primary, Every, 90 days). */
export const PURCHASE_CONVERSION_NAME = "Website purchase (orders)";

/** Google accepts click conversions up to 90 days after the click; keep a margin. */
export const PURCHASE_UPLOAD_DAYS = 85;

export type PurchaseUpload = {
  gclid: string;
  /** "2026-11-13 23:48:13+0530": the time the order was paid, India time. */
  time: string;
  /** What was kept, after any refund (₹). */
  value: number;
  /** Order number, so Google drops a sale uploaded twice. */
  orderId: string;
};

type OrderLike = {
  orderNumber: number;
  paidAt: Date | null;
  status: string;
  priceInr: number | null;
  items: { unitPriceInr: number; qty: number }[] | null;
  refundedInr: number | null;
  attribution: unknown;
};

const GCLID = /^[A-Za-z0-9_\-.~]{10,500}$/;

/** The Google click id behind an order: the visit's own, or the ad click remembered with it. */
function gclidOf(attribution: unknown): string | null {
  const a = attribution as { clickId?: { type?: string; value?: string }; ad?: { clickId?: { type?: string; value?: string } } } | null;
  for (const c of [a?.clickId, a?.ad?.clickId]) {
    if (c?.type === "gclid" && typeof c.value === "string" && GCLID.test(c.value)) return c.value;
  }
  return null;
}

const IST_MS = 5.5 * 3_600_000;
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "yyyy-MM-dd HH:mm:ss+0530" in India time. Google Ads rejects "+05:30" (colon in the
 * offset) in the Conversion Time column: every daily upload failed from 28 Nov to 2 Dec 2026
 * with "The value '2026-11-13 23:48:13+05:30' in column 'Conversion Time' is invalid".
 * Documented form: "yyyy-MM-dd HH:mm:ss+z", 4-digit offset (support.google.com/google-ads/answer/7014069).
 */
export function istConversionTime(d: Date): string {
  const t = new Date(d.getTime() + IST_MS);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())} ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}+0530`;
}

/** Paid orders with a Google click id, paid in the last PURCHASE_UPLOAD_DAYS days. Cancelled and refunded orders are left out. */
export function purchaseUploads(orders: OrderLike[], now = Date.now()): PurchaseUpload[] {
  const since = now - PURCHASE_UPLOAD_DAYS * 86_400_000;
  const rows: PurchaseUpload[] = [];
  for (const o of orders) {
    if (!o.paidAt || o.paidAt.getTime() < since || o.status === "cancelled" || o.status === "refunded") continue;
    const gclid = gclidOf(o.attribution);
    if (!gclid) continue;
    const gross = o.priceInr ?? (o.items ?? []).reduce((s, i) => s + i.unitPriceInr * i.qty, 0);
    const value = Math.max(0, gross - (o.refundedInr ?? 0));
    if (value <= 0) continue;
    rows.push({ gclid, time: istConversionTime(o.paidAt), value, orderId: String(o.orderNumber).padStart(5, "0") });
  }
  return rows.sort((a, b) => a.time.localeCompare(b.time));
}
