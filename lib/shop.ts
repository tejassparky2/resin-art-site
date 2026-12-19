import "server-only";
import { z } from "zod";
import { notifyOwner } from "@/lib/alerts";
import { markCartIdOrdered, markCartOrdered } from "@/lib/data/carts";
import { createOrder, updateOrder } from "@/lib/data/orders";
import { listProducts } from "@/lib/data/site";
import type { Attribution } from "@/lib/attribution";
import type { OrderItem, OrderShipping } from "@/lib/db/schema";
import { unitPrice } from "@/lib/site-types";
import { errStr, log } from "@/lib/log";
import { createOrderPaymentLink } from "@/lib/payments";
import { checkReferral } from "@/lib/referral-check";
import { cleanPhotos, MAX_PHOTOS } from "@/lib/order-photos";
import { existingPhotos } from "@/lib/storage";
import { normalizePhone } from "@/lib/utils";
import { describeSource } from "@/lib/attribution";
import { getOrder } from "@/lib/data/orders";

/**
 * Catalog checkout (cart → order). The browser only says *what* it wants;
 * names, prices and the total always come from the catalog in the database.
 */
export const MAX_QTY = 50;
export const MAX_LINES = 20;

const text = (max: number) => z.string().trim().max(max);

export const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[a-z0-9-]{1,80}$/),
        sizeId: z.string().min(1).max(40),
        qty: z.number().int().min(1).max(MAX_QTY),
        baseText: text(40).default(""),
        photos: z.array(z.string()).max(MAX_PHOTOS).default([]),
      }),
    )
    .min(1, "Your cart is empty.")
    .max(MAX_LINES, "That's a lot of items. Please message us on WhatsApp for bulk orders."),
  shipping: z.object({
    name: text(80).min(2, "Please enter your full name."),
    phone: text(20),
    email: z.union([z.literal(""), z.string().trim().max(120).email("That email address doesn't look right.")]).default(""),
    line1: text(160).min(5, "Please enter your full address (house / street)."),
    line2: text(160).default(""),
    city: text(60).min(2, "Please enter your city."),
    state: text(60).min(2, "Please choose your state."),
    pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code."),
    notes: text(500).default(""),
  }),
  consent: z.literal(true, { message: "Please agree to receive WhatsApp updates about your order." }),
  restoredFrom: z.string().uuid().optional().catch(undefined),
  marketing: z.boolean().optional().catch(false),
  referralCode: z.string().trim().max(20).optional().catch(undefined),
  /** "Need it by" (YYYY-MM-DD), optional. */
  needBy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
});

export type CheckoutInput = z.input<typeof checkoutSchema>;

export type CheckoutResult =
  | { ok: true; orderId: string; paymentUrl: string | null }
  | { ok: false; error: string };

export function summarizeItems(items: Pick<OrderItem, "productName" | "qty">[]): string {
  return items.map((i) => (i.qty > 1 ? `${i.productName} ×${i.qty}` : i.productName)).join(", ");
}

export async function placeShopOrder(raw: unknown, ctx: { origin: string; ip?: string; ownerId?: string | null; attribution?: Attribution | null }): Promise<CheckoutResult> {
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check your details." };
  const { items: wanted, shipping: s } = parsed.data;
  const phone = normalizePhone(s.phone);
  if (!phone) return { ok: false, error: "Enter a valid 10-digit WhatsApp number." };

  const catalog = new Map((await listProducts()).map((p) => [p.id, p]));
  // Only photos that were really uploaded as order photos are attached.
  const uploaded = await existingPhotos(wanted.flatMap((w) => cleanPhotos(w.photos)));
  // Bulk prices count every piece of the same size in the cart (e.g. 10 different keychains).
  const sizeQty = new Map<string, number>();
  for (const w of wanted) sizeQty.set(`${w.productId}/${w.sizeId}`, (sizeQty.get(`${w.productId}/${w.sizeId}`) ?? 0) + w.qty);
  const items: OrderItem[] = [];
  for (const w of wanted) {
    const product = catalog.get(w.productId);
    const size = product?.sizes.find((z) => z.id === w.sizeId);
    if (!product || !size) return { ok: false, error: "Something in your cart is no longer available. Please remove it and try again." };
    if (!size.priceInr) return { ok: false, error: `${product.name} (${size.label}) is priced on request. Please message us on WhatsApp.` };
    items.push({
      productId: product.id,
      productName: product.name,
      sizeId: size.id,
      sizeLabel: size.label,
      unitPriceInr: unitPrice(size, sizeQty.get(`${w.productId}/${w.sizeId}`) ?? w.qty)!,
      qty: w.qty,
      baseText: w.baseText,
      imageUrl: product.imageUrl,
      photos: cleanPhotos(w.photos).filter((u) => uploaded.has(u)),
    });
  }
  const subtotal = items.reduce((sum, i) => sum + i.unitPriceInr * i.qty, 0);
  // Referral discount: checked on the server, never trusted from the browser.
  let referral: { code: string; discountInr: number; referrerOrderId: string; referrerNumber: number } | null = null;
  if (parsed.data.referralCode) {
    const check = await checkReferral(parsed.data.referralCode, phone);
    if (!check.ok) return { ok: false, error: check.error };
    referral = { ...check, discountInr: Math.min(check.discountInr, subtotal - 1) };
  }
  const discount = referral?.discountInr ?? 0;
  const total = subtotal - discount;
  const needBy = parsed.data.needBy && parsed.data.needBy >= new Date().toISOString().slice(0, 10) ? parsed.data.needBy : undefined;
  const shipping: OrderShipping = { ...s, phone, marketing: parsed.data.marketing === true, ...(needBy ? { needBy } : {}) };
  const summary = summarizeItems(items);
  const first = items[0];
  const orderId = crypto.randomUUID();

  let orderNumber = 0;
  try {
    orderNumber = await createOrder({
      id: orderId,
      source: "shop",
      sessionId: null,
      imageUrl: items.find((i) => i.imageUrl)?.imageUrl ?? "/brand/mark.svg",
      productId: first.productId,
      productName: items.length === 1 && first.qty === 1 ? first.productName : summary,
      sizeId: first.sizeId,
      sizeLabel: items.length === 1 ? first.sizeLabel : `${items.reduce((n, i) => n + i.qty, 0)} items`,
      baseText: items.length === 1 ? first.baseText || null : null,
      priceInr: total,
      customerName: shipping.name,
      whatsapp: phone,
      customerIp: ctx.ip && ctx.ip !== "local" ? ctx.ip : null,
      attribution: ctx.attribution ?? null,
      items,
      shipping,
      status: "new",
      discountInr: discount,
      referralCode: referral?.code ?? null,
      referrerOrderId: referral?.referrerOrderId ?? null,
    });
  } catch (err) {
    log("error", "shop_order_failed", { err: errStr(err) });
    return { ok: false, error: "We couldn't save your order just now. Please try again in a moment." };
  }

  let paymentUrl: string | null = null;
  const link = await createOrderPaymentLink({
    orderId,
    amountInr: total,
    description: summary.slice(0, 120),
    customerName: shipping.name,
    customerEmail: shipping.email || undefined,
    whatsapp: phone,
    origin: ctx.origin,
  });
  if (link) {
    paymentUrl = link.url;
    await updateOrder(orderId, { status: "awaiting_payment", paymentProvider: link.provider, paymentLinkId: link.id, paymentLinkUrl: link.url });
  }

  if (parsed.data.restoredFrom) await markCartIdOrdered(parsed.data.restoredFrom, orderId).catch(() => {});
  if (ctx.ownerId) {
    await markCartOrdered(ctx.ownerId, orderId, { name: shipping.name, phone }).catch((err) =>
      log("error", "cart_mark_failed", { orderId, err: errStr(err) }),
    );
  }
  log("info", "shop_order", { orderId, total, lines: items.length, referral: referral?.code });
  const placed = await getOrder(orderId).catch(() => null);
  void notifyOwner({
    type: "order",
    source: describeSource(placed?.attribution),
    orderId,
    orderNumber,
    productName: summary,
    sizeLabel: items.length === 1 ? first.sizeLabel : `${items.length} products`,
    priceInr: total,
    baseText: items.length === 1 ? first.baseText || null : null,
    customerName: shipping.name,
    whatsapp: phone,
    paymentLink: Boolean(paymentUrl),
    items,
    shipTo: `${shipping.city}, ${shipping.state} ${shipping.pincode}`,
    ...(referral ? { referral: `${referral.code} (from order #${String(referral.referrerNumber).padStart(5, "0")}) — ₹${discount} off; send the referrer their reward once this ships` } : {}),
    ...(needBy ? { needBy } : {}),
  });
  return { ok: true, orderId, paymentUrl };
}
