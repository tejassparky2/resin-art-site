import "server-only";
import { headers } from "next/headers";
import { z } from "zod";
import { isStaffDevice } from "@/lib/admin-auth";
import { isBotUserAgent } from "@/lib/analytics-ua";
import { createOrder, getOrder, updateOrder, type OrderRow } from "@/lib/data/orders";
import { listProducts } from "@/lib/data/site";
import { errStr, log } from "@/lib/log";
import { metaRequestContext } from "@/lib/meta";
import { getResolvedAttribution } from "@/lib/owner";
import { checkoutMode, createOrderPaymentLink } from "@/lib/payments";
import { ipFromHeaders } from "@/lib/ratelimit";
import { unitPrice } from "@/lib/site-types";
import { siteOrigin } from "@/lib/site-url";
import { cleanPhoto } from "@/lib/order-photos";
import { cleanBaseText } from "@/lib/pay-details";
import { isPrivateImage } from "@/lib/storage";
import { normalizePhone } from "@/lib/utils";
import { refreshOrderSource, sourceUnknown, withPhoneSource } from "@/lib/data/order-source";

/**
 * Payment links the owner makes in Admin → Orders for deals agreed on
 * WhatsApp (a custom couple piece, a corporate batch, a special price).
 * Each one is a real order (source "custom") with our own Cashfree pay page,
 * so it gets an order number, is marked paid automatically, and — once the
 * customer opens the link on their phone — is credited to where they first
 * came from (Google Ads, Meta, ChatGPT…).
 */

export const MAX_LINK_INR = 500_000;

export const customLinkSchema = z
  .object({
    productId: z.string().trim().max(80).default(""),
    sizeId: z.string().trim().max(40).default(""),
    qty: z.coerce.number().int().min(1, "Quantity must be at least 1.").max(500, "For more than 500 pieces, split the order.").default(1),
    description: z.string().trim().max(120).default(""),
    amount: z.string().trim().max(12).default(""),
    customerName: z.string().trim().min(2, "Enter the customer's name.").max(80),
    whatsapp: z.string().trim().max(20),
    note: z.string().trim().max(500).default(""),
    baseText: z.string().max(200).default(""),
    /** The design the customer approved (uploaded in the form). */
    approvedImage: z.string().trim().max(200).default(""),
  })
  .refine((v) => v.productId || v.description.length >= 3, { message: "Choose a product or describe what they're buying.", path: ["description"] });

export type CustomLinkInput = z.input<typeof customLinkSchema>;

/** Catalog price for qty pieces of a size (bulk price when qty reaches the bulk minimum). */
export function catalogTotal(size: { priceInr: number | null; bulkMinQty?: number | null; bulkPriceInr?: number | null }, qty: number): number | null {
  const each = unitPrice(size, qty);
  return each ? each * qty : null;
}

/** "₹4,999" / "4999" / "4,999.00" → 4999; anything else → null. */
export function parseRupees(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, "").replace(/\.0+$/, "");
  if (!/^\d{1,7}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n >= 1 && n <= MAX_LINK_INR ? n : null;
}

export type CustomLinkResult =
  | { ok: true; orderId: string; orderNumber: number; url: string; amountInr: number; title: string; whatsapp: string; customerName: string }
  | { ok: false; error: string };

export async function createCustomPaymentLink(raw: unknown): Promise<CustomLinkResult> {
  const parsed = customLinkSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the details." };
  const v = parsed.data;
  const phone = normalizePhone(v.whatsapp);
  if (!phone) return { ok: false, error: "Enter the customer's 10-digit WhatsApp number." };
  if (!(await checkoutMode())) {
    return { ok: false, error: "Online payment isn't set up (Cashfree keys or UPI in Settings), so a payment link can't be made." };
  }

  const approvedImageUrl = cleanPhoto(v.approvedImage);
  if (v.approvedImage && !(approvedImageUrl && (await isPrivateImage(approvedImageUrl)))) return { ok: false, error: "That photo didn't upload properly. Please add it again." };

  let title = v.description;
  let productId = "custom";
  let sizeId = "custom";
  let sizeLabel = v.qty > 1 ? `${v.qty} pieces` : "Custom";
  let imageUrl = "/brand/mark.svg";
  let amount = v.amount ? parseRupees(v.amount) : null;
  if (v.amount && amount === null) return { ok: false, error: `Enter the amount in rupees (₹1 – ₹${MAX_LINK_INR.toLocaleString("en-IN")}).` };

  if (v.productId) {
    const product = (await listProducts()).find((p) => p.id === v.productId);
    const size = product?.sizes.find((s) => s.id === v.sizeId) ?? (product?.sizes.length === 1 ? product.sizes[0] : undefined);
    if (!product) return { ok: false, error: "That product isn't in the catalog any more." };
    if (!size) return { ok: false, error: `Choose a size for ${product.name}.` };
    productId = product.id;
    sizeId = size.id;
    sizeLabel = v.qty > 1 ? `${size.label} × ${v.qty}` : size.label;
    imageUrl = product.imageUrl || imageUrl;
    title = v.description || (v.qty > 1 ? `${product.name} ×${v.qty}` : product.name);
    amount ??= catalogTotal(size, v.qty);
    if (!amount) return { ok: false, error: `${product.name} (${size.label}) has no price — type the amount.` };
  }
  if (!amount) return { ok: false, error: "Enter the amount in rupees." };

  const orderId = crypto.randomUUID();
  let orderNumber = 0;
  try {
    orderNumber = await createOrder({
      id: orderId,
      source: "custom",
      sessionId: null,
      imageUrl,
      approvedImageUrl,
      productId,
      productName: title.slice(0, 120),
      sizeId,
      sizeLabel,
      baseText: cleanBaseText(v.baseText),
      priceInr: amount,
      customerName: v.customerName,
      whatsapp: phone,
      status: "new",
      adminNotes: v.note ? `Payment link: ${v.note}` : "Payment link made in admin",
    });
  } catch (err) {
    log("error", "custom_link_order_failed", { err: errStr(err) });
    return { ok: false, error: "Couldn't save the order — please try again." };
  }

  const link = await createOrderPaymentLink({
    orderId,
    amountInr: amount,
    description: title.slice(0, 120),
    customerName: v.customerName,
    whatsapp: phone,
    origin: siteOrigin(),
  });
  if (!link) {
    // Keep the order (it has a number now) but say plainly that there's no online link.
    await updateOrder(orderId, { status: "new" });
    return { ok: false, error: `Order ${orderNumber} was saved, but the payment gateway didn't give a link. Try again in a minute or take payment on WhatsApp.` };
  }
  await updateOrder(orderId, { status: "awaiting_payment", paymentProvider: link.provider, paymentLinkId: link.id, paymentLinkUrl: link.url });
  log("info", "custom_link_created", { orderId, amount, provider: link.provider });
  return { ok: true, orderId, orderNumber, url: link.url, amountInr: amount, title: title.slice(0, 120), whatsapp: phone, customerName: v.customerName };
}

/**
 * The first time the customer (not the owner) opens a payment-link order,
 * remember where this visitor originally came from — the same first-touch +
 * latest-ad cookie the shop checkout uses — and their Meta click cookies, so
 * WhatsApp-closed sales count for the right channel in Admin → Ads.
 *
 * Link previews don't count: when the owner pastes the link, WhatsApp fetches
 * it from the owner's phone, so every order got the shop's own Wi-Fi IP and a
 * source guessed from it (owner, 17 Dec 2026: "why all order shows same ip?").
 * Nor do browsers marked as the shop's own.
 */
export async function claimCustomOrderVisitor(order: OrderRow): Promise<void> {
  if (order.source !== "custom" || order.metaClick || order.paidAt) return;
  try {
    const h = await headers();
    if (isBotUserAgent(h.get("user-agent")) || (await isStaffDevice())) return;
    const attribution = await getResolvedAttribution();
    const ip = ipFromHeaders(h);
    const meta = metaRequestContext(h, ip);
    // Re-read so two tabs opening at once don't both write.
    const fresh = await getOrder(order.id);
    if (!fresh || fresh.metaClick) return;
    // The customer's connection (the order was made in admin, so it had none) lets the connection clue work too.
    await updateOrder(order.id, {
      // A source already found from the number stays first; this visit adds its ad click and Google visitor.
      ...(attribution ? { attribution: sourceUnknown(fresh.attribution) ? attribution : withPhoneSource(attribution, fresh.attribution!) } : {}),
      ...(!fresh.customerIp && ip && ip !== "local" ? { customerIp: ip } : {}),
      metaClick: { fbp: meta.fbp, fbc: meta.fbc, userAgent: meta.userAgent },
    });
    // Then every other clue: the same number, photo, email, browser… (lib/data/order-source.ts).
    await refreshOrderSource(order.id);
    log("info", "custom_link_visitor", { orderId: order.id, source: attribution?.source ?? null, ad: attribution?.ad?.source ?? null });
  } catch (err) {
    log("warn", "custom_link_visitor_failed", { orderId: order.id, err: errStr(err) });
  }
}
