import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { trackUrl } from "@/lib/couriers";
import { getDb } from "@/lib/db/client";
import { orders, settings, type OrderStatus } from "@/lib/db/schema";

type OrderRow = typeof orders.$inferSelect;
import { listCouriers } from "@/lib/data/couriers";
import { getSettings } from "@/lib/data/site";
import { emailConfigured, isEmail, sendEmail } from "@/lib/email";
import { errStr, log } from "@/lib/log";
import { renderOrderEmail, type OrderEmailData, type OrderEmailKind } from "@/lib/order-email-templates";
import { referralCodeFor } from "@/lib/referral";
import { siteBase } from "@/lib/structured-data";
import { formatInr, orderNo } from "@/lib/utils";

/**
 * Automatic order update emails to the customer (owner, 18 Dec 2026), from
 * support@yours3dindia.com through Brevo (lib/email.ts). Each one goes at
 * most once per order (orders.emails_sent), only to an order with an email
 * address, and only while switched on in Admin → Alerts. Never throws: an
 * email failing must never break an order.
 */
export type OrderEmailsConfig = { enabled: boolean };
const KEY = "order-emails";

/** The statuses that send an email when an order moves to them. */
export const STATUS_EMAIL: Partial<Record<OrderStatus, OrderEmailKind>> = {
  paid: "paid",
  in_production: "in_production",
  shipped: "shipped",
  delivered: "delivered",
};

export async function getOrderEmailsConfig(): Promise<OrderEmailsConfig> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return { enabled: true, ...((row?.value as Partial<OrderEmailsConfig>) ?? {}) };
}

export async function saveOrderEmailsConfig(next: OrderEmailsConfig): Promise<void> {
  const db = await getDb();
  await db
    .insert(settings)
    .values({ key: KEY, value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
}

/** Everything one email needs, from the order and the site settings. */
export async function orderEmailData(order: OrderRow, kind: OrderEmailKind): Promise<OrderEmailData> {
  const s = await getSettings();
  const courier = order.courier ? (await listCouriers()).find((c) => c.name === order.courier) : undefined;
  const amount = order.priceInr ?? (order.items ?? []).reduce((n, i) => n + i.unitPriceInr * i.qty, 0);
  return {
    kind,
    brandName: s.brandName || "Yours3D",
    siteUrl: siteBase(),
    orderId: order.id,
    orderNo: orderNo(order.orderNumber),
    customerName: order.shipping?.name ?? order.customerName ?? null,
    productName: order.productName,
    amountLabel: amount > 0 ? formatInr(amount) : null,
    courier: order.courier,
    trackingId: order.trackingId,
    trackUrl: trackUrl(courier, order.trackingId),
    googleReviewUrl: s.googleReviewUrl || null,
    whatsapp: s.whatsapp || null,
    referral: kind === "delivered" && s.referralDiscountInr > 0 ? { code: referralCodeFor(order.orderNumber), rewardInr: s.referralDiscountInr } : null,
  };
}

/** The customer's address for updates, or null. */
export function orderEmailAddress(order: Pick<OrderRow, "shipping">): string | null {
  const email = order.shipping?.email?.trim();
  return email && isEmail(email) ? email : null;
}

/**
 * Sends one update for an order, once. "tracking" only goes when the shipped
 * email already went without a tracking number.
 */
export async function sendOrderEmail(orderId: string, kind: OrderEmailKind): Promise<boolean> {
  try {
    if (!emailConfigured()) return false;
    if (!(await getOrderEmailsConfig()).enabled) return false;
    const db = await getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) return false;
    const to = orderEmailAddress(order);
    if (!to) return false;
    const sent = order.emailsSent ?? {};
    if (kind === "tracking" && (!sent.shipped || sent.tracking || !order.trackingId)) return false;
    // A shipped email that already carries the number also counts as the tracking email.
    const keys = kind === "shipped" && order.trackingId ? ["shipped", "tracking"] : [kind];
    const stamp = new Date().toISOString();
    const patch = Object.fromEntries(keys.map((k) => [k, stamp]));
    // Claim it first (UPDATE … WHERE not sent yet), so two saves at once send one email.
    const claimed = await db
      .update(orders)
      .set({ emailsSent: sql`coalesce(${orders.emailsSent}, '{}'::jsonb) || ${JSON.stringify(patch)}::jsonb` })
      .where(and(eq(orders.id, orderId), sql`(coalesce(${orders.emailsSent}, '{}'::jsonb) -> ${kind}) is null`))
      .returning({ id: orders.id });
    if (claimed.length === 0) return false;
    const data = await orderEmailData(order, kind);
    const mail = renderOrderEmail(data);
    const ok = await sendEmail({ to, toName: data.customerName ?? undefined, ...mail, tags: [`order-${kind}`] }, data.brandName);
    if (!ok) {
      // Not sent: free the claim so the next change can try again.
      await db
        .update(orders)
        .set({ emailsSent: sql`coalesce(${orders.emailsSent}, '{}'::jsonb) - ${sql.raw(`array[${keys.map((k) => `'${k}'`).join(",")}]`)}::text[]` })
        .where(eq(orders.id, orderId));
    }
    return ok;
  } catch (err) {
    log("warn", "order_email.failed", { orderId, kind, error: errStr(err) });
    return false;
  }
}
