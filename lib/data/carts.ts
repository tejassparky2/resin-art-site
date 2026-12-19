import "server-only";
import { and, desc, eq, gt, gte, lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { carts, orders, shopEvents, type CartLineRow } from "@/lib/db/schema";
import { listProducts } from "@/lib/data/site";
import { cleanPhotos } from "@/lib/order-photos";
import { normalizePhone } from "@/lib/utils";

export type CartRow = typeof carts.$inferSelect;

/** A cart counts as abandoned after this long without changes. */
export const ABANDON_AFTER_MINUTES = Number(process.env.CART_ABANDON_MINUTES ?? 60);

function cleanLines(raw: unknown): CartLineRow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((l) => l && typeof l.productId === "string" && typeof l.sizeId === "string")
    .slice(0, 20)
    .map((l) => ({
      productId: String(l.productId).slice(0, 80),
      sizeId: String(l.sizeId).slice(0, 40),
      qty: Math.min(10, Math.max(1, Math.floor(Number(l.qty) || 1))),
      baseText: String(l.baseText ?? "").slice(0, 40),
      photos: cleanPhotos(l.photos),
    }));
}

/**
 * Mirror a browser's cart on the server (priced from the catalog), record
 * funnel events, and remember the WhatsApp number typed at checkout.
 */
export async function syncCart(
  ownerId: string,
  input: { lines: unknown; checkout?: boolean; contact?: { name?: unknown; phone?: unknown } },
): Promise<{ id: string }> {
  const db = await getDb();
  const lines = cleanLines(input.lines);
  const catalog = new Map((await listProducts()).map((p) => [p.id, p]));
  let itemCount = 0;
  let valueInr = 0;
  for (const l of lines) {
    const price = catalog.get(l.productId)?.sizes.find((s) => s.id === l.sizeId)?.priceInr;
    if (!price) continue;
    itemCount += l.qty;
    valueInr += price * l.qty;
  }

  const [existing] = await db.select().from(carts).where(eq(carts.ownerId, ownerId)).limit(1);
  const now = new Date();
  const phone = input.contact ? normalizePhone(String(input.contact.phone ?? "")) : null;
  const name = input.contact ? String(input.contact.name ?? "").trim().slice(0, 80) : "";
  const contact = phone ? { customerPhone: phone, ...(name ? { customerName: name } : {}) } : {};

  let id: string;
  let previousCount = 0;
  let checkoutAt: Date | null = null;
  if (!existing) {
    if (itemCount === 0) return { id: "" }; // nothing to remember
    id = crypto.randomUUID();
    await db.insert(carts).values({ id, ownerId, lines, itemCount, valueInr, ...contact, createdAt: now, updatedAt: now });
  } else {
    id = existing.id;
    // Shopping again after an order starts a fresh cart.
    const fresh = existing.status === "ordered" && itemCount > 0;
    previousCount = fresh ? 0 : existing.itemCount;
    checkoutAt = fresh ? null : existing.checkoutAt;
    await db
      .update(carts)
      .set({
        lines,
        itemCount,
        valueInr,
        ...contact,
        ...(fresh ? { status: "active" as const, orderId: null, checkoutAt: null, followedUpAt: null, createdAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(carts.id, id));
  }

  if (itemCount > previousCount) {
    await db.insert(shopEvents).values({ id: crypto.randomUUID(), ownerId, type: "add_to_cart" });
  }
  if (input.checkout && itemCount > 0 && !checkoutAt) {
    await db.update(carts).set({ checkoutAt: now }).where(eq(carts.id, id));
    await db.insert(shopEvents).values({ id: crypto.randomUUID(), ownerId, type: "checkout" });
  }
  return { id };
}

/** Lines of a cart, for the "restore my cart" link. */
export async function getCartLines(id: string): Promise<CartLineRow[] | null> {
  const db = await getDb();
  const [row] = await db.select({ lines: carts.lines, status: carts.status }).from(carts).where(eq(carts.id, id)).limit(1);
  return row && row.status === "active" ? row.lines : null;
}

export async function markCartOrdered(ownerId: string, orderId: string, contact: { name: string; phone: string }): Promise<void> {
  const db = await getDb();
  await db
    .update(carts)
    .set({ status: "ordered", orderId, customerName: contact.name, customerPhone: contact.phone, updatedAt: new Date() })
    .where(eq(carts.ownerId, ownerId));
}

/** The cart a WhatsApp follow-up link reopened on another device. */
export async function markCartIdOrdered(id: string, orderId: string): Promise<void> {
  const db = await getDb();
  await db
    .update(carts)
    .set({ status: "ordered", orderId, updatedAt: new Date() })
    .where(and(eq(carts.id, id), eq(carts.status, "active")));
}

export async function setCartFollowedUp(id: string, followedUp: boolean): Promise<void> {
  const db = await getDb();
  await db.update(carts).set({ followedUpAt: followedUp ? new Date() : null }).where(eq(carts.id, id));
}

/** Carts with items that were left alone for a while (newest first). */
export async function listAbandonedCarts(limit = 200): Promise<CartRow[]> {
  const db = await getDb();
  const idleSince = new Date(Date.now() - ABANDON_AFTER_MINUTES * 60_000);
  return db
    .select()
    .from(carts)
    .where(and(eq(carts.status, "active"), gt(carts.itemCount, 0), lt(carts.updatedAt, idleSince)))
    .orderBy(desc(carts.updatedAt))
    .limit(limit);
}

export type Funnel = {
  addedToCart: number;
  reachedCheckout: number;
  ordersPlaced: number;
  paymentStarted: number;
  paid: number;
  orderValueInr: number;
  paidValueInr: number;
  abandoned: number;
  abandonedWithContact: number;
  abandonedValueInr: number;
};

/** Shop funnel for the last `days` days (shop orders only; studio orders are separate). */
export async function shopFunnel(days: number): Promise<Funnel> {
  const db = await getDb();
  const since = new Date(Date.now() - days * 86_400_000);
  const idleSince = new Date(Date.now() - ABANDON_AFTER_MINUTES * 60_000);
  const distinctOwners = async (type: "add_to_cart" | "checkout") => {
    const [r] = await db
      .select({ n: sql<number>`count(distinct ${shopEvents.ownerId})::int` })
      .from(shopEvents)
      .where(and(eq(shopEvents.type, type), gte(shopEvents.createdAt, since)));
    return r?.n ?? 0;
  };
  const shop = and(eq(orders.source, "shop"), gte(orders.createdAt, since));
  const [[o], [abandoned], addedToCart, reachedCheckout] = await Promise.all([
    db
      .select({
        placed: sql<number>`count(*)::int`,
        paymentStarted: sql<number>`count(${orders.paymentLinkId})::int`,
        paid: sql<number>`count(${orders.paidAt})::int`,
        value: sql<number>`coalesce(sum(${orders.priceInr}) filter (where ${orders.status} <> 'cancelled'), 0)::int`,
        paidValue: sql<number>`coalesce(sum(${orders.priceInr}) filter (where ${orders.paidAt} is not null), 0)::int`,
      })
      .from(orders)
      .where(shop),
    db
      .select({
        n: sql<number>`count(*)::int`,
        withContact: sql<number>`count(${carts.customerPhone})::int`,
        value: sql<number>`coalesce(sum(${carts.valueInr}), 0)::int`,
      })
      .from(carts)
      .where(and(eq(carts.status, "active"), gt(carts.itemCount, 0), lt(carts.updatedAt, idleSince), gte(carts.updatedAt, since))),
    distinctOwners("add_to_cart"),
    distinctOwners("checkout"),
  ]);
  return {
    addedToCart,
    reachedCheckout,
    ordersPlaced: o?.placed ?? 0,
    paymentStarted: o?.paymentStarted ?? 0,
    paid: o?.paid ?? 0,
    orderValueInr: o?.value ?? 0,
    paidValueInr: o?.paidValue ?? 0,
    abandoned: abandoned?.n ?? 0,
    abandonedWithContact: abandoned?.withContact ?? 0,
    abandonedValueInr: abandoned?.value ?? 0,
  };
}

