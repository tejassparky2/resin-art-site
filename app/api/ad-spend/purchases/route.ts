import { and, gte, isNotNull } from "drizzle-orm";
import { checkAdSpendSyncKey } from "@/lib/admin-auth";
import { getDb } from "@/lib/db/client";
import { orders } from "@/lib/db/schema";
import { PURCHASE_CONVERSION_NAME, PURCHASE_UPLOAD_DAYS, purchaseUploads } from "@/lib/google-ads-purchases";
import { log } from "@/lib/log";

/**
 * Read by the Google Ads script (same key as /api/ad-spend/sync): paid orders
 * from Google ad clicks, to upload to the "Website purchase (orders)"
 * conversion. Click id, time, value and order number only: no names or numbers.
 *
 *   GET → { conversionName, rows: [{ gclid, time, value, orderId }] }
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m || !checkAdSpendSyncKey(m[1])) return Response.json({ error: "Forbidden" }, { status: 403 });
  const db = await getDb();
  const since = new Date(Date.now() - PURCHASE_UPLOAD_DAYS * 86_400_000);
  const paid = await db
    .select({
      orderNumber: orders.orderNumber,
      paidAt: orders.paidAt,
      status: orders.status,
      priceInr: orders.priceInr,
      items: orders.items,
      refundedInr: orders.refundedInr,
      attribution: orders.attribution,
    })
    .from(orders)
    .where(and(isNotNull(orders.paidAt), gte(orders.paidAt, since)));
  const rows = purchaseUploads(paid.map((o) => ({ ...o, paidAt: o.paidAt ? new Date(o.paidAt) : null })));
  log("info", "google_ads_purchases_read", { rows: rows.length });
  return Response.json({ conversionName: PURCHASE_CONVERSION_NAME, rows }, { headers: { "Cache-Control": "no-store" } });
}
