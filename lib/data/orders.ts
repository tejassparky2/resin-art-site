import "server-only";
import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { notifyOwner } from "@/lib/alerts";
import { purchaseEventId, sendMetaEvent } from "@/lib/meta";
import { reportPurchaseToGoogle } from "@/lib/google-analytics";
import { siteBase } from "@/lib/structured-data";
import { getDb } from "@/lib/db/client";
import { carts, orders, printJobs, reviews, sessions, type OrderProgress, type OrderStatus } from "@/lib/db/schema";
import { refreshOrderSource } from "@/lib/data/order-source";
import { sendOrderEmail, STATUS_EMAIL } from "@/lib/order-emails";

export {
  adTouchByPhone,
  phoneSourceFirst,
  refreshOrderSource,
  sourceByPayingBrowser,
  sourceByPhone,
  sourceUnknown,
  withPhoneAd,
  withPhoneSource,
} from "@/lib/data/order-source";

export type OrderRow = typeof orders.$inferSelect;

/**
 * Saves a new order and returns its running number (#00001…). Studio orders
 * inherit where the customer came from from their design session.
 */
export async function createOrder(order: typeof orders.$inferInsert): Promise<number> {
  const db = await getDb();
  let attribution = order.attribution ?? null;
  if (!attribution && order.sessionId) {
    const [s] = await db.select({ a: sessions.attribution }).from(sessions).where(eq(sessions.id, order.sessionId)).limit(1);
    attribution = s?.a ?? null;
  }
  const [row] = await db.insert(orders).values({ ...order, attribution }).returning({ orderNumber: orders.orderNumber });
  // Every clue (number, email, photo, browser, connection, name): lib/data/order-source.ts.
  // Payment-link orders get their visitor's source when the link is opened (claimCustomOrderVisitor).
  if (order.source !== "custom") await refreshOrderSource(order.id);
  return row.orderNumber;
}

export async function getOrder(id: string): Promise<OrderRow | null> {
  const db = await getDb();
  const [row] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return row ?? null;
}

export async function getOrderByPaymentLink(linkId: string): Promise<OrderRow | null> {
  const db = await getDb();
  const [row] = await db.select().from(orders).where(eq(orders.paymentLinkId, linkId)).limit(1);
  return row ?? null;
}

export async function listOrders(limit = 300): Promise<OrderRow[]> {
  const db = await getDb();
  return db.select().from(orders).orderBy(desc(orders.createdAt)).limit(limit);
}

export async function updateOrder(
  id: string,
  patch: Partial<Pick<OrderRow, "status" | "adminNotes" | "paymentProvider" | "paymentLinkId" | "paymentLinkUrl" | "paymentId" | "paidAt" | "metaClick" | "attribution" | "refundedInr" | "refundedAt" | "customerIp" | "shipping" | "approvedImageUrl" | "photos" | "shipBy" | "baseText" | "items" | "courier" | "trackingId" | "sentOn">>,
): Promise<void> {
  const db = await getDb();
  // Order update emails (lib/order-emails.ts): only when the status really changes, or a tracking number arrives.
  const emailKind = patch.status ? STATUS_EMAIL[patch.status] : undefined;
  const before = emailKind ? await getOrder(id) : null;
  await db.update(orders).set({ ...patch, updatedAt: new Date() }).where(eq(orders.id, id));
  if (emailKind && before && before.status !== patch.status) void sendOrderEmail(id, emailKind);
  else if (patch.trackingId) void sendOrderEmail(id, "tracking");
}

/**
 * Mark an order paid (idempotent). Never moves an order backwards: one that
 * is already in production / shipped stays there.
 *
 * The first payment is claimed atomically (UPDATE … WHERE paid_at IS NULL):
 * the Cashfree webhook and the customer's return to the order page often
 * arrive in the same second, and both used to send the "Payment received"
 * alert (order #00017, 5 Nov 2026). Only the call that sets paid_at reports
 * the purchase to the owner and to Meta.
 */
export async function markOrderPaid(id: string, paymentId?: string): Promise<void> {
  const order = await getOrder(id);
  if (!order) return;
  const early: OrderStatus[] = ["new", "awaiting_payment", "cancelled"];
  const db = await getDb();
  const claimed = await db
    .update(orders)
    .set({
      ...(early.includes(order.status) ? { status: "paid" as const } : {}),
      paidAt: new Date(),
      ...(paymentId ? { paymentId } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(orders.id, id), isNull(orders.paidAt)))
    .returning({ id: orders.id });
  if (claimed.length === 0) {
    // Already paid (the other confirmation got there first): only fill in a missing payment id.
    if (paymentId && !order.paymentId) await updateOrder(id, { paymentId });
    return;
  }
  void sendOrderEmail(id, "paid");
  // Paid: make sure the source and any ad get the credit, from every clue (lib/data/order-source.ts). Never throws.
  await refreshOrderSource(id);
  void reportPurchaseToMeta(order);
  // Paid in another browser than the Google ad click: tell Google from here (lib/google-analytics.ts).
  void getOrder(id)
    .then((paid) => (paid ? reportPurchaseToGoogle(paid) : "skipped"))
    .catch(() => {});
  void notifyOwner({
    type: "paid",
    orderId: order.id,
    orderNumber: order.orderNumber,
    productName: order.productName,
    sizeLabel: order.sizeLabel,
    priceInr: order.priceInr,
    whatsapp: order.whatsapp,
  });
}

/**
 * Server-side Purchase for Meta (Conversions API). Same event_id as the
 * browser Pixel on the order page, so Meta counts it once. Never throws.
 */
export async function reportPurchaseToMeta(order: OrderRow): Promise<void> {
  const value = order.priceInr ?? (order.items ?? []).reduce((n, i) => n + i.unitPriceInr * i.qty, 0);
  await sendMetaEvent({
    name: "Purchase",
    eventId: purchaseEventId(order.id),
    url: `${siteBase()}/order/${order.id}`,
    user: {
      phone: order.whatsapp,
      email: order.shipping?.email,
      name: order.shipping?.name ?? order.customerName,
      city: order.shipping?.city,
      state: order.shipping?.state,
      pincode: order.shipping?.pincode,
      externalId: order.whatsapp,
      ip: order.customerIp,
      userAgent: order.metaClick?.userAgent,
      fbp: order.metaClick?.fbp,
      fbc: order.metaClick?.fbc,
    },
    custom: {
      value,
      currency: "INR",
      content_type: "product",
      content_ids: order.items?.length ? order.items.map((i) => i.productId) : [order.productId],
      num_items: order.items?.length ? order.items.reduce((n, i) => n + i.qty, 0) : 1,
      order_id: order.orderNumber ? String(order.orderNumber) : order.id,
    },
  });
}

const PAID: OrderStatus[] = ["paid", "in_production", "shipped", "delivered"];

export async function getOrderByNumber(orderNumber: number): Promise<OrderRow | null> {
  const db = await getDb();
  const [row] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
  return row ?? null;
}

/** Has this WhatsApp number ever completed (paid for) an order? */
export async function hasPaidOrder(phone: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.whatsapp, phone), inArray(orders.status, PAID)))
    .limit(1);
  return Boolean(row);
}

/**
 * The genuinely most-ordered size of a product among real paid orders in the
 * last 120 days — only when it has at least `min` orders, so "Most popular"
 * is never shown on thin or made-up data.
 */
export async function popularSizeId(productId: string, min = 3): Promise<string | null> {
  const db = await getDb();
  const since = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({ items: orders.items, sizeId: orders.sizeId, productId: orders.productId })
    .from(orders)
    .where(and(inArray(orders.status, PAID), gte(orders.createdAt, since)));
  const counts = new Map<string, number>();
  for (const r of rows) {
    const lines = r.items?.length ? r.items : [{ productId: r.productId, sizeId: r.sizeId, qty: 1 }];
    for (const l of lines) if (l.productId === productId) counts.set(l.sizeId, (counts.get(l.sizeId) ?? 0) + l.qty);
  }
  let best: string | null = null;
  let bestN = 0;
  for (const [id, n] of counts) if (n > bestN) [best, bestN] = [id, n];
  return bestN >= min ? best : null;
}

export async function addOrderProgress(id: string, update: OrderProgress): Promise<void> {
  const order = await getOrder(id);
  if (!order) return;
  const db = await getDb();
  await db
    .update(orders)
    .set({ progress: [...(order.progress ?? []), update].slice(-20), updatedAt: new Date() })
    .where(eq(orders.id, id));
}

/**
 * Permanently removes cancelled orders (e.g. test orders), with the cart that
 * became them and any review left on them. Only cancelled orders can go, so a
 * real order can't vanish by accident. No ids = every cancelled order.
 * Returns how many were deleted.
 */
export async function deleteCancelledOrders(ids?: string[]): Promise<number> {
  const db = await getDb();
  const cancelled = eq(orders.status, "cancelled");
  const gone = await db
    .delete(orders)
    .where(ids ? and(cancelled, inArray(orders.id, ids)) : cancelled)
    .returning({ id: orders.id });
  const goneIds = gone.map((o) => o.id);
  if (goneIds.length) {
    await db.delete(carts).where(inArray(carts.orderId, goneIds));
    await db.delete(reviews).where(inArray(reviews.orderId, goneIds));
    await db.update(printJobs).set({ orderId: null }).where(inArray(printJobs.orderId, goneIds));
    await db.update(orders).set({ referrerOrderId: null }).where(inArray(orders.referrerOrderId, goneIds));
  }
  return goneIds.length;
}
