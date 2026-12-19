"use server";

import { setCorporateStatus } from "@/lib/data/corporate";
import { addAdSpend, deleteAdSpend } from "@/lib/data/ads";
import { syncMetaSpend } from "@/lib/ad-spend-sync";
import { isMpSecret, saveAdsLeadSendTo, saveMeasurementSecret } from "@/lib/google-analytics";
import { adsSendToFrom } from "@/lib/google-ads-tag";
import { getMetaConfig, isPixelId, saveMetaConfig, sendMetaEvent } from "@/lib/meta";
import { siteBase } from "@/lib/structured-data";
import { emailConfigured, isEmail, sendEmail } from "@/lib/email";
import { ORDER_EMAIL_KINDS, renderOrderEmail } from "@/lib/order-email-templates";
import { saveOrderEmailsConfig } from "@/lib/order-emails";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  checkPassword,
  endAdminSession,
  requireAdmin,
  startAdminSession,
} from "@/lib/admin-auth";
import { orderStatuses } from "@/lib/db/schema";
import { grossValue } from "@/lib/order-status";
import { addOrderProgress, deleteCancelledOrders, getOrder, markOrderPaid, reportPurchaseToMeta, updateOrder } from "@/lib/data/orders";
import { checkOrderPayment } from "@/lib/payments";
import { cleanPhoto } from "@/lib/order-photos";
import { cleanShipBy } from "@/lib/ship-by";
import { cleanBaseText } from "@/lib/pay-details";
import { isPrivateImage } from "@/lib/storage";
import { createCustomPaymentLink } from "@/lib/custom-order";
import type { PriceList } from "@/lib/site-types";
import { removeFalAdminKey, saveFalAdminKey } from "@/lib/fal-billing";
import { isPolicySlug, unfilledPlaceholders } from "@/lib/policies";
import {
  alertsConnected,
  formatOwnerEvent,
  getAlertsConfig,
  isBotToken,
  ensureTelegramWebhook,
  saveAlertsConfig,
  telegramDetectChat,
  telegramGetMe,
  telegramSend,
} from "@/lib/alerts";
import { recordFollowUp, setFollowedUp, stopFollowUps } from "@/lib/data/sessions";
import { setCartFollowedUp } from "@/lib/data/carts";
import { createReview, deleteReview, setReviewProof, setReviewReply, setReviewStatus } from "@/lib/data/reviews";
import {
  addGalleryItem,
  deleteFaq,
  deleteGalleryItem,
  deleteProduct,
  savePolicy,
  getProduct,
  getSettings,
  saveSettings,
  updateGalleryItem,
  upsertFaq,
  upsertProduct,
} from "@/lib/data/site";
import { log } from "@/lib/log";
import { ipFromHeaders, rateLimit } from "@/lib/ratelimit";
import { isValidUpiId } from "@/lib/upi";
import { formatInr, normalizePhone, slugify, UUID_RE } from "@/lib/utils";

export type FormState = { ok?: boolean; error?: string; message?: string; n?: number } | undefined;

function refreshSite() {
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- auth

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ip = ipFromHeaders(await headers());
  // Per visitor IP: 5 tries per 15 minutes and 20 per day, so password
  // guessing is slow even from one address that keeps coming back.
  const burst = await rateLimit(`admin-login:${ip}`, 5, 15 * 60);
  const daily = burst.ok ? await rateLimit(`admin-login-day:${ip}`, 20, 24 * 60 * 60) : burst;
  if (!burst.ok || !daily.ok) {
    log("warn", "admin_login_limited", { ip });
    const minutes = Math.ceil(Math.min(burst.ok ? daily.retryAfter : burst.retryAfter, 24 * 60 * 60) / 60);
    return { error: `Too many attempts. Try again in ${minutes > 90 ? `${Math.ceil(minutes / 60)} hours` : `${minutes} minutes`}.` };
  }
  if (!checkPassword(String(form.get("password") ?? ""))) {
    log("warn", "admin_login_failed", { ip });
    await new Promise((r) => setTimeout(r, 400));
    return { error: "Wrong password." };
  }
  log("info", "admin_login", { ip });
  await startAdminSession();
  redirect("/admin");
}

export async function logoutAction() {
  await endAdminSession();
  redirect("/admin/login");
}

// ---------------------------------------------------------------- leads & orders

/** Workshop progress photo on an order ("printing layer by layer!") — shown on the customer's order page. */
export async function addOrderProgressAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const url = String(form.get("url") ?? "").trim();
  const caption = String(form.get("caption") ?? "").trim().slice(0, 120);
  if (!/^\/api\/files\/[0-9a-f-]{36}$/.test(url)) return { error: "Upload a photo first." };
  if (!(await getOrder(id))) return { error: "Order not found." };
  await addOrderProgress(id, { url, caption, at: new Date().toISOString() });
  revalidatePath("/admin/orders");
  return { ok: true, message: "Posted — the customer sees it on their order page." };
}

/** Text on the base: one box per piece for cart orders, one for the rest. Empty clears it. */
export async function setBaseTextAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const order = await getOrder(id);
  if (!order) return { error: "Order not found." };
  const texts = form.getAll("baseText").map(cleanBaseText);
  if (order.items?.length) {
    if (texts.length !== order.items.length) return { error: "This order changed. Reload the page and try again." };
    const items = order.items.map((item, i) => ({ ...item, baseText: texts[i] ?? "" }));
    await updateOrder(id, { items, baseText: items.length === 1 ? texts[0] : null });
  } else {
    await updateOrder(id, { baseText: texts[0] ?? null });
  }
  revalidatePath("/admin/orders");
  return { ok: true, message: "Saved" };
}

/** The day the owner plans to ship an order, picked on its row; "" clears it. */
export async function setShipByAction(id: string, raw: string): Promise<{ error?: string }> {
  await requireAdmin();
  const day = cleanShipBy(raw);
  if (raw && !day) return { error: "Pick a valid date." };
  if (!(await getOrder(String(id)))) return { error: "Order not found." };
  await updateOrder(String(id), { shipBy: day });
  revalidatePath("/admin/orders");
  return {};
}

/** The design the customer approved: shown on the order card, their order page and the pay page. Empty removes it. */
export async function setApprovedImageAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const raw = String(form.get("approvedImage") ?? "").trim();
  const url = cleanPhoto(raw);
  if (raw && !(url && (await isPrivateImage(url)))) return { error: "That photo didn't upload properly. Please add it again." };
  if (!(await getOrder(id))) return { error: "Order not found." };
  await updateOrder(id, { approvedImageUrl: url });
  revalidatePath("/admin/orders");
  return { ok: true, message: url ? "Saved. The order now shows this photo." : "Photo removed." };
}

const REVIEW_SOURCES = ["whatsapp", "instagram", "in_person"] as const;

/**
 * A REAL customer's review received elsewhere (WhatsApp, Instagram, in
 * person), added with their permission. Never for invented reviews — the
 * e-commerce rules forbid posting reviews in the name of consumers.
 */
export async function addCustomerReviewAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  if (form.get("consent") !== "on") return { error: "Tick the box to confirm this is a real customer's words, shared with their permission." };
  const name = text("name", 60);
  const body = text("body", 1500);
  const rating = Number(form.get("rating"));
  const source = text("source", 20) as (typeof REVIEW_SOURCES)[number];
  if (name.length < 2) return { error: "Add the customer's name (first name is fine)." };
  if (body.length < 10) return { error: "Paste what the customer said (at least a sentence)." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose a star rating." };
  if (!REVIEW_SOURCES.includes(source)) return { error: "Choose where the review came from." };
  const productId = text("productId", 80) || null;
  const photoUrl = text("photoUrl", 200);
  await createReview({
    id: crypto.randomUUID(),
    productId: productId && /^[a-z0-9-]{1,80}$/.test(productId) ? productId : null,
    name,
    city: text("city", 60),
    rating,
    body,
    photoUrl: /^\/api\/files\/[0-9a-f-]{36}$/.test(photoUrl) ? photoUrl : null,
    source,
    sourceNote: text("sourceNote", 120),
    status: "approved",
    approvedAt: new Date(),
  });
  refreshSite();
  revalidatePath("/admin/reviews");
  return { ok: true, message: "Review added and published." };
}

export async function setReviewStatusAction(id: string, status: "approved" | "hidden" | "pending") {
  await requireAdmin();
  await setReviewStatus(id, status);
  refreshSite();
  revalidatePath("/admin/reviews");
}

export async function setCorporateStatusAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!UUID_RE.test(id) || !["new", "quoted", "won", "lost"].includes(status)) return;
  await setCorporateStatus(id, status as "new" | "quoted" | "won" | "lost");
  revalidatePath("/admin/corporate");
}

export async function deleteReviewAction(id: string) {
  await requireAdmin();
  await deleteReview(id);
  refreshSite();
  revalidatePath("/admin/reviews");
}

export async function replyReviewAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const reply = String(form.get("reply") ?? "").trim().slice(0, 1000);
  if (!id) return { error: "Review not found." };
  await setReviewReply(id, reply);
  refreshSite();
  revalidatePath("/admin/reviews");
  return { ok: true, message: reply ? "Reply saved." : "Reply removed." };
}

/** Attach (or remove) a screenshot of the customer's own message as proof the review is real. */
export async function reviewProofAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const proofUrl = String(form.get("proofUrl") ?? "").trim();
  if (!id) return { error: "Review not found." };
  if (proofUrl && !/^\/api\/files\/[0-9a-f-]{36}$/.test(proofUrl)) return { error: "Upload the screenshot first." };
  if (proofUrl && form.get("consent") !== "on") return { error: "Tick the box to confirm the customer is happy for their message to be shown." };
  await setReviewProof(id, proofUrl || null);
  refreshSite();
  revalidatePath("/admin/reviews");
  return { ok: true, message: proofUrl ? "Proof added — it shows under the review." : "Proof removed." };
}

export async function setCartFollowedUpAction(cartId: string, followedUp: boolean) {
  await requireAdmin();
  await setCartFollowedUp(cartId, followedUp);
  revalidatePath("/admin/carts");
}

export async function setFollowedUpAction(sessionId: string, followedUp: boolean) {
  await requireAdmin();
  await setFollowedUp(sessionId, followedUp);
  revalidatePath("/admin");
}

/** Dashboard WhatsApp tap: one message of the follow-up sequence sent (owner, 11 Nov 2026). */
export async function recordFollowUpAction(sessionId: string) {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return;
  await recordFollowUp(sessionId);
  revalidatePath("/admin");
}

/** Admin → Design chats: block or unblock this chat's browser and WhatsApp number from the studio (owner, 2 Dec 2026). */
export async function setStudioBlockAction(sessionId: string, block: boolean) {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return;
  const { setStudioBlock } = await import("@/lib/studio-block");
  await setStudioBlock(sessionId, block);
  revalidatePath("/admin/sessions");
}

/** Bought, said no, or asked to stop: no more follow-up reminders (or start them again). */
export async function stopFollowUpsAction(sessionId: string, stop: boolean) {
  await requireAdmin();
  await stopFollowUps(sessionId, stop);
  revalidatePath("/admin");
}

const orderSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(orderStatuses),
  adminNotes: z.string().max(2000),
  refundedInr: z.coerce.number().int().min(1).max(10_000_000).optional(),
});

export async function updateOrderAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = orderSchema.safeParse({
    id: form.get("id"),
    status: form.get("status"),
    adminNotes: String(form.get("adminNotes") ?? ""),
    refundedInr: form.get("status") === "refunded" ? form.get("refundedInr") || undefined : undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "refundedInr") ? "Enter the amount refunded in ₹." : "Invalid order update." };
  const { id, status, adminNotes, refundedInr } = parsed.data;
  const existing = await getOrder(id);
  if (!existing) return { error: "Order not found." };
  // Refunded (owner, 20 Nov 2026): record how much went back so analytics count only what was kept.
  if (status === "refunded") {
    if (!existing.paidAt) return { error: "Only a paid order can be refunded. Cancel it instead." };
    if (!refundedInr) return { error: "Enter the amount refunded in ₹." };
    if (refundedInr > grossValue(existing)) return { error: `The refund can't be more than the ${formatInr(grossValue(existing))} paid.` };
  }
  await updateOrder(id, {
    status,
    adminNotes,
    ...(status === "refunded"
      ? { refundedInr, refundedAt: existing.refundedAt ?? new Date() }
      : existing.refundedInr != null
        ? { refundedInr: null, refundedAt: null }
        : {}),
    // Record when payment was confirmed, once (e.g. paid via UPI on WhatsApp).
    ...(status === "paid" && !existing.paidAt ? { paidAt: new Date() } : {}),
  });
  // Paid by UPI / on WhatsApp and marked here: still report the Purchase to Meta once.
  if (status === "paid" && !existing.paidAt) void reportPurchaseToMeta({ ...existing, status, paidAt: new Date() });
  revalidatePath("/admin/orders");
  return { ok: true, message: "Saved" };
}

/** Deletes one cancelled order (no id: every cancelled order). Other statuses are never deleted. */
export async function deleteCancelledOrdersAction(id?: string) {
  await requireAdmin();
  await deleteCancelledOrders(id ? [id] : undefined);
  revalidatePath("/admin", "layout");
}

/** Ask the payment gateway for the link's status and record a payment. */
export async function checkPaymentAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const order = await getOrder(String(form.get("id") ?? ""));
  if (!order?.paymentLinkId) return { error: "This order has no payment link." };
  const result = await checkOrderPayment(order.paymentProvider, order.paymentLinkId);
  if (!result) return { error: "Couldn't reach the payment gateway. Try again." };
  if (!result.paid) return { ok: true, message: "Not paid yet" };
  await markOrderPaid(order.id, result.paymentId);
  revalidatePath("/admin/orders");
  return { ok: true, message: "Payment received — marked paid" };
}

// ---------------------------------------------------------------- products

const sizeSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(60),
  priceInr: z.number().int().positive().max(10_000_000).nullable(),
  bulkMinQty: z.number().int().min(2).max(50).nullable(),
  bulkPriceInr: z.number().int().positive().max(10_000_000).nullable(),
});

const productSchema = z.object({
  originalId: z.string().optional(),
  name: z.string().trim().min(2, "Name is required").max(80),
  tagline: z.string().trim().max(120),
  description: z.string().trim().max(10000),
  imageUrl: z.string().max(500).nullable(),
  images: z.array(z.string().max(500).regex(/^(\/api\/files\/|https:\/\/)/, "Photos must be uploaded here.")).max(12, "Up to 12 extra photos."),
  aiNotes: z.string().trim().max(500),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(9999),
  sizes: z.array(sizeSchema).min(1, "Add at least one size").max(8),
});

export async function saveProductAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const labels = form.getAll("sizeLabel").map(String);
  const prices = form.getAll("sizePrice").map(String);
  const ids = form.getAll("sizeId").map(String);
  const bulkQtys = form.getAll("sizeBulkQty").map(String);
  const bulkPrices = form.getAll("sizeBulkPrice").map(String);
  const num = (v: string | undefined) => (v?.replace(/[^\d]/g, "") ? Number(v.replace(/[^\d]/g, "")) : null);
  const sizes = labels
    .map((label, i) => {
      const priceInr = num(prices[i]);
      // A bulk price needs both fields and must be cheaper than the normal price.
      const bulkMinQty = num(bulkQtys[i]);
      const bulkPriceInr = num(bulkPrices[i]);
      const bulk = priceInr && bulkMinQty && bulkPriceInr && bulkPriceInr < priceInr;
      return {
        id: (ids[i] || slugify(label) || `size-${i + 1}`).slice(0, 40),
        label: label.trim(),
        priceInr,
        bulkMinQty: bulk ? Math.min(Math.max(bulkMinQty, 2), 50) : null,
        bulkPriceInr: bulk ? bulkPriceInr : null,
      };
    })
    .filter((s) => s.label);
  const imageUrl = String(form.get("imageUrl") ?? "").trim();

  const parsed = productSchema.safeParse({
    originalId: String(form.get("originalId") ?? "") || undefined,
    name: form.get("name"),
    tagline: String(form.get("tagline") ?? ""),
    description: String(form.get("description") ?? ""),
    imageUrl: imageUrl || null,
    images: form.getAll("images").map((v) => String(v).trim()).filter(Boolean),
    aiNotes: String(form.get("aiNotes") ?? ""),
    active: form.get("active") === "on",
    sortOrder: Number(form.get("sortOrder") ?? 0) || 0,
    sizes,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const p = parsed.data;
  if (p.imageUrl && !/^(\/api\/files\/|https:\/\/)/.test(p.imageUrl)) {
    return { error: "Image must be uploaded here or be an https:// link." };
  }
  const sizeIds = new Set(p.sizes.map((s) => s.id));
  if (sizeIds.size !== p.sizes.length) return { error: "Each size needs a different name." };

  let id = p.originalId;
  if (!id) {
    const base = slugify(p.name) || "product";
    id = base;
    for (let n = 2; await getProduct(id); n++) id = `${base}-${n}`;
  }
  await upsertProduct({
    id,
    name: p.name,
    tagline: p.tagline,
    description: p.description,
    // The first photo is the main one: if it was removed, the next one moves up.
    imageUrl: p.imageUrl ?? p.images[0] ?? null,
    images: p.imageUrl ? p.images : p.images.slice(1),
    aiNotes: p.aiNotes,
    active: p.active,
    sortOrder: p.sortOrder,
    sizes: p.sizes,
  });
  refreshSite();
  redirect("/admin/products?saved=1");
}

export async function deleteProductAction(id: string) {
  await requireAdmin();
  await deleteProduct(id);
  refreshSite();
}

export async function setProductActiveAction(id: string, active: boolean) {
  await requireAdmin();
  const product = await getProduct(id);
  if (!product) return;
  await upsertProduct({ ...product, active });
  refreshSite();
}

// ---------------------------------------------------------------- gallery

/**
 * Gallery photos double as "Recent orders" (owner, 10 Nov 2026): a real
 * finished piece, the city it went to and the product. A customer's piece
 * goes public only with their OK, so the form asks for it every time.
 */
export async function addGalleryAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  // From an order card the photo is a picked progress photo or a new upload.
  const imageUrl = String(form.get("imageUrl") || form.get("uploadUrl") || "").trim();
  if (!/^(\/api\/files\/|https:\/\/)/.test(imageUrl)) return { error: "Upload a photo first." };
  if (form.get("consent") !== "on") return { error: "Tick the box: the customer agreed to show this photo (or it's your own piece)." };
  const productId = String(form.get("productId") ?? "").trim();
  const orderId = String(form.get("orderId") ?? "").trim();
  if (orderId && !(await getOrder(orderId))) return { error: "Order not found." };
  await addGalleryItem({
    imageUrl,
    title: String(form.get("title") ?? "").trim().slice(0, 80),
    caption: String(form.get("caption") ?? "").trim().slice(0, 200),
    sortOrder: Number(form.get("sortOrder") ?? 10) || 0,
    city: String(form.get("city") ?? "").trim().slice(0, 60),
    productId: productId && (await getProduct(productId)) ? productId : null,
    orderId: orderId || null,
    consentAt: new Date(),
  });
  refreshSite();
  revalidatePath("/admin/orders");
  return { ok: true, message: orderId ? "Added to Recent orders" : "Added to gallery" };
}

export async function updateGalleryAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!id) return { error: "Missing item" };
  await updateGalleryItem(id, {
    title: String(form.get("title") ?? "").trim().slice(0, 80),
    caption: String(form.get("caption") ?? "").trim().slice(0, 200),
    sortOrder: Number(form.get("sortOrder") ?? 0) || 0,
    city: String(form.get("city") ?? "").trim().slice(0, 60),
  });
  refreshSite();
  return { ok: true, message: "Saved" };
}

export async function deleteGalleryAction(id: string) {
  await requireAdmin();
  await deleteGalleryItem(id);
  refreshSite();
}

// ---------------------------------------------------------------- settings & FAQ

/** A social profile link as a clean https URL (tracking query dropped); anything else → "". */
function profileUrl(raw: string): string {
  if (!raw) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.protocol === "https:" || u.protocol === "http:" ? `https://${u.host}${u.pathname.replace(/\/$/, "")}` : "";
  } catch {
    return "";
  }
}

export async function saveSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const text = (k: string, max = 300) => String(form.get(k) ?? "").trim().slice(0, max);
  const rawWhatsapp = text("whatsapp", 30);
  const whatsapp = rawWhatsapp ? normalizePhone(rawWhatsapp) : "";
  if (whatsapp === null) return { error: "WhatsApp number should be 10 digits, or include the country code." };
  const email = text("email", 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email address doesn't look right." };
  const brandName = text("brandName", 60);
  if (!brandName) return { error: "Brand name is required." };
  const grievanceEmail = text("grievanceEmail", 120);
  if (grievanceEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(grievanceEmail)) return { error: "The grievance officer's email doesn't look right." };
  /** Whole, non-negative numbers (days, rupees); blank or junk → the fallback. */
  const days = (k: string, fallback: number) => {
    const n = Number(text(k, 10));
    return text(k, 10) !== "" && Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 9999) : fallback;
  };
  await saveSettings({
    brandName,
    tagline: text("tagline", 120),
    whatsapp: whatsapp && whatsapp.length === 10 ? `91${whatsapp}` : whatsapp,
    email,
    phone: text("phone", 30),
    city: text("city", 80),
    instagram: text("instagram", 120),
    facebook: profileUrl(text("facebook", 200)),
    youtube: profileUrl(text("youtube", 200)),
    linkedin: profileUrl(text("linkedin", 200)),
    address: text("address", 300),
    shippingInfo: text("shippingInfo", 1000),
    materials: text("materials", 1000),
    aiFacts: text("aiFacts", 4000),
    announcement: text("announcement", 160),
    legalName: text("legalName", 120),
    registrationNo: text("registrationNo", 80),
    grievanceName: text("grievanceName", 80),
    grievanceEmail,
    designDays: days("designDays", 1),
    productionDaysMin: days("productionDaysMin", 7),
    productionDaysMax: Math.max(days("productionDaysMax", 10), days("productionDaysMin", 7)),
    deliveryDaysMin: days("deliveryDaysMin", 2),
    deliveryDaysMax: Math.max(days("deliveryDaysMax", 5), days("deliveryDaysMin", 2)),
    referralDiscountInr: Math.min(5000, days("referralDiscountInr", 0)),
    guarantees: text("guarantees", 600),
    founderName: text("founderName", 60),
    ga4Id: /^G-[A-Z0-9]{4,20}$/.test(text("ga4Id", 30).toUpperCase()) ? text("ga4Id", 30).toUpperCase() : "",
    googleReviewUrl: profileUrl(text("googleReviewUrl", 300)),
  });
  refreshSite();
  return { ok: true, message: "Settings saved" };
}

export async function saveUpiSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const upiId = String(form.get("upiId") ?? "").trim();
  const upiName = String(form.get("upiName") ?? "").trim().slice(0, 50);
  const upiEnabled = form.get("upiEnabled") === "on";
  if (upiId && !isValidUpiId(upiId)) return { error: "That UPI ID doesn't look right — it should look like name@bank (e.g. 9876543210@ptyes)." };
  if (upiEnabled && !upiId) return { error: "Add your UPI ID to turn on UPI payments." };
  await saveSettings({ upiId, upiName, upiEnabled });
  refreshSite();
  return { ok: true, message: upiEnabled ? "Saved — checkout now collects payment by UPI" : "Saved" };
}

export async function markCatalogReviewedAction() {
  await requireAdmin();
  await saveSettings({ catalogReviewed: true });
  revalidatePath("/admin");
}

export async function saveFaqAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const question = String(form.get("question") ?? "").trim().slice(0, 200);
  const answer = String(form.get("answer") ?? "").trim().slice(0, 2000);
  if (!question || !answer) return { error: "Question and answer are both required." };
  await upsertFaq({
    id: String(form.get("id") ?? "") || crypto.randomUUID(),
    question,
    answer,
    sortOrder: Number(form.get("sortOrder") ?? 0) || 0,
  });
  refreshSite();
  return { ok: true, message: "Saved" };
}

export async function deleteFaqAction(id: string) {
  await requireAdmin();
  await deleteFaq(id);
  refreshSite();
}

// ---------------------------------------------------------------- policy pages

export async function savePolicyAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const slug = String(form.get("slug") ?? "");
  if (!isPolicySlug(slug)) return { error: "Unknown page." };
  const body = String(form.get("body") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 20_000);
  const published = form.get("published") === "on";
  if (published) {
    if (!body) return { error: "Write the page (or insert the starter draft) before publishing." };
    const left = unfilledPlaceholders(body);
    if (left.length) {
      return {
        error: `Replace ${left.length === 1 ? "this placeholder" : `these ${left.length} placeholders`} before publishing: ${left.slice(0, 4).join(", ")}${left.length > 4 ? " …" : ""}`,
      };
    }
  }
  await savePolicy(slug, { body, published });
  refreshSite();
  return { ok: true, message: published ? "Published" : "Saved as draft (not visible on the site)" };
}

// ---------------------------------------------------------------- analytics: import past visits

export async function importPastVisitsAction(): Promise<FormState> {
  await requireAdmin();
  try {
    const { importPastVisits } = await import("@/lib/data/analytics");
    const r = await importPastVisits(siteBase());
    revalidatePath("/admin/analytics");
    return { ok: true, message: `Imported ${r.sessions} past sessions (${r.events} events).` };
  } catch (err) {
    return { error: `Import failed: ${err instanceof Error ? err.message.slice(0, 160) : "unknown error"}` };
  }
}

// ---------------------------------------------------------------- Meta Pixel + Conversions API

export async function saveMetaSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const pixelId = String(form.get("pixelId") ?? "").replace(/\s/g, "");
  const capiToken = String(form.get("capiToken") ?? "").trim();
  const testEventCode = String(form.get("testEventCode") ?? "").trim().slice(0, 40);
  const domainVerification = String(form.get("domainVerification") ?? "").trim().replace(/^.*content="([^"]+)".*$/, "$1").slice(0, 100);
  if (pixelId && !isPixelId(pixelId)) return { error: "The Pixel ID is the long number in Events Manager (digits only)." };
  if (capiToken && !/^[A-Za-z0-9_-]{40,}$/.test(capiToken)) return { error: "That doesn't look like a Conversions API token — copy the whole token from Events Manager → Settings." };
  if (testEventCode && !/^[A-Za-z0-9]{3,40}$/.test(testEventCode)) return { error: "The test event code looks like TEST12345." };
  if (domainVerification && !/^[A-Za-z0-9]{10,100}$/.test(domainVerification)) return { error: "Paste only the code inside content=\"…\" of the meta tag." };
  await saveMetaConfig({ pixelId, testEventCode, domainVerification, ...(capiToken ? { capiToken } : {}) });
  refreshSite();
  revalidatePath("/admin/meta");
  return { ok: true, message: "Saved" };
}

/** Admin → Meta setup → Ad spend: the Marketing API key (ads_read) and the ad account; then reads spend once. */
export async function saveMetaSpendAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const adsToken = String(form.get("adsToken") ?? "").trim();
  const adAccountId = String(form.get("adAccountId") ?? "").replace(/\s/g, "").replace(/^act_?/, "");
  if (adsToken && !/^[A-Za-z0-9_-]{40,}$/.test(adsToken)) return { error: "That doesn't look like a Meta access key — copy the whole key (it starts with EAA)." };
  if (adAccountId && !/^\d{6,20}$/.test(adAccountId)) return { error: "The ad account ID is the number after act= in the Ads Manager address." };
  await saveMetaConfig({ adAccountId, ...(adsToken ? { adsToken } : {}) });
  const r = await syncMetaSpend();
  revalidatePath("/admin/meta");
  revalidatePath("/admin/ads");
  if (!r.ok) return { error: `Saved, but Meta said: ${r.error}` };
  const total = r.days.reduce((s, d) => s + d.amountInr, 0);
  return { ok: true, message: `Connected: ₹${total.toLocaleString("en-IN")} spent in the last 7 days is now in Admin → Analytics → Ads.` };
}

/** Admin → Ads → "Teach Google who buys": the GA4 Measurement Protocol secret. */
export async function saveGaSecretAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const secret = String(form.get("mpSecret") ?? "").trim();
  if (!isMpSecret(secret)) return { error: "Paste the secret value from Google Analytics (letters, numbers, - and _)." };
  await saveMeasurementSecret(secret);
  revalidatePath("/admin/ads");
  return { ok: true, message: "Saved. Sales paid in another browser will now reach Google Ads." };
}

/** Admin → Ads: the Google Ads lead conversion (AW-<id>/<label>); empty turns it off. */
export async function saveAdsLeadTagAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const raw = String(form.get("sendTo") ?? "").trim();
  const sendTo = adsSendToFrom(raw);
  if (raw && !sendTo) return { error: "Paste the send_to value from Google Ads — it looks like AW-123456789/AbCdEfGhIj." };
  await saveAdsLeadSendTo(sendTo);
  revalidatePath("/admin/ads");
  refreshSite();
  return { ok: true, message: sendTo ? "Saved. Studio leads now go straight to Google Ads." : "Removed. Studio leads no longer go to Google Ads directly." };
}

/** Admin → Ads → "Read Meta now". */
export async function refreshMetaSpendAction(): Promise<FormState> {
  await requireAdmin();
  const r = await syncMetaSpend();
  revalidatePath("/admin/ads");
  return r.ok ? { ok: true, message: "Meta spend updated." } : { error: r.error };
}

export async function sendMetaTestAction(): Promise<FormState> {
  await requireAdmin();
  const c = await getMetaConfig();
  if (!isPixelId(c.pixelId) || !c.capiToken) return { error: "Save the Pixel ID and the access token first." };
  const ok = await sendMetaEvent({ name: "PageView", eventId: `admin-test-${Date.now()}`, url: `${siteBase()}/`, user: { externalId: "admin-test" } });
  return ok
    ? { ok: true, message: c.testEventCode ? "Sent — check Events Manager → Test events." : "Meta accepted it. Add a test event code to see it under Test events." }
    : { error: "Meta rejected it — check the Pixel ID and token (details are in the server log)." };
}

// ---------------------------------------------------------------- phone alerts (Telegram)

export async function saveTelegramTokenAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const token = String(form.get("token") ?? "").trim();
  if (!isBotToken(token)) return { error: "That doesn't look like a bot token — copy the whole line BotFather sent (numbers:letters)." };
  const me = await telegramGetMe(token);
  if (!me.ok) return { error: me.error };
  const current = await getAlertsConfig();
  await saveAlertsConfig({
    telegramBotToken: token,
    telegramBotUsername: me.username,
    telegramChatId: current.telegramBotToken === token ? current.telegramChatId : "",
    telegramWebhookUrl: current.telegramBotToken === token ? current.telegramWebhookUrl : "",
  });
  revalidatePath("/admin/alerts");
  return { ok: true, message: `Connected to @${me.username}` };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState passes the previous state
export async function detectTelegramChatAction(_prev: FormState): Promise<FormState> {
  await requireAdmin();
  const c = await getAlertsConfig();
  if (!c.telegramBotToken) return { error: "Add your bot token first." };
  const chat = await telegramDetectChat(c.telegramBotToken);
  if (!chat.ok) return { error: chat.error };
  // Detecting the chat switched replies off (see telegramDetectChat); switch them back on.
  const saved = await saveAlertsConfig({ telegramChatId: chat.chatId, telegramWebhookUrl: "" });
  await telegramSend(c.telegramBotToken, chat.chatId, formatOwnerEvent({ type: "test" }));
  await ensureTelegramWebhook(saved);
  revalidatePath("/admin/alerts");
  revalidatePath("/admin");
  return { ok: true, message: `Alerts will go to ${chat.name}. A test message is on its way.` };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState passes the previous state
export async function sendTestAlertAction(_prev: FormState): Promise<FormState> {
  await requireAdmin();
  const c = await getAlertsConfig();
  if (!alertsConnected(c)) return { error: "Finish the setup steps first." };
  const sent = await telegramSend(c.telegramBotToken, c.telegramChatId, formatOwnerEvent({ type: "test" }));
  if (sent) await ensureTelegramWebhook(c);
  return sent ? { ok: true, message: "Test alert sent — check Telegram." } : { error: "Telegram didn't accept the message. Press Start in your bot and try again." };
}

export async function setNotifyLeadsAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  await saveAlertsConfig({ notifyLeads: form.get("notifyLeads") === "on" });
  revalidatePath("/admin/alerts");
  return { ok: true, message: "Saved" };
}

export async function disconnectAlertsAction() {
  await requireAdmin();
  await saveAlertsConfig({ telegramBotToken: "", telegramBotUsername: "", telegramChatId: "", telegramWebhookUrl: "" });
  revalidatePath("/admin/alerts");
  revalidatePath("/admin");
}

// ---------------------------------------------------------------- fal.ai credits

export async function saveFalAdminKeyAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const key = String(form.get("falAdminKey") ?? "").trim();
  if (key.length < 20) return { error: "Paste the whole key from fal.ai (it's long)." };
  const result = await saveFalAdminKey(key);
  if (!result.ok) return { error: result.error };
  revalidatePath("/admin");
  return { ok: true, message: `Connected — ${result.currency} ${result.balance.toFixed(2)} left` };
}

export async function removeFalAdminKeyAction() {
  await requireAdmin();
  await removeFalAdminKey();
  revalidatePath("/admin");
}

// ---------------------------------------------------------------- ads

export async function addAdSpendAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const channel = String(form.get("channel") ?? "");
  const day = String(form.get("day") ?? "");
  const amount = Number(String(form.get("amount") ?? "").replace(/[^\d]/g, ""));
  if (channel !== "Google" && channel !== "Meta") return { error: "Choose Google Ads or Meta ads." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Choose the date." };
  if (!amount || amount > 10_000_000) return { error: "Enter the amount in rupees." };
  await addAdSpend({ channel, day, amountInr: amount, note: String(form.get("note") ?? "").trim().slice(0, 80) });
  revalidatePath("/admin/ads");
  return { ok: true, message: "Spend added." };
}

export async function deleteAdSpendAction(id: string) {
  await requireAdmin();
  if (!UUID_RE.test(id)) return;
  await deleteAdSpend(id);
  revalidatePath("/admin/ads");
}

export type PaymentLinkState =
  | { ok: true; orderNumber: number; url: string; amountInr: number; title: string; whatsapp: string; customerName: string }
  | { ok?: false; error: string }
  | undefined;

/** Admin → Orders → New payment link: a real order + Cashfree pay page for a WhatsApp deal. */
export async function createPaymentLinkAction(_prev: PaymentLinkState, form: FormData): Promise<PaymentLinkState> {
  await requireAdmin();
  const get = (k: string) => String(form.get(k) ?? "");
  const result = await createCustomPaymentLink({
    productId: get("productId"),
    sizeId: get("sizeId"),
    qty: get("qty") || "1",
    description: get("description"),
    amount: get("amount"),
    customerName: get("customerName"),
    whatsapp: get("whatsapp"),
    note: get("note"),
    approvedImage: get("approvedImage"),
    baseText: get("baseText"),
  });
  if (!result.ok) return { error: result.error };
  revalidatePath("/admin/orders");
  const { orderNumber, url, amountInr, title, whatsapp, customerName } = result;
  return { ok: true, orderNumber, url, amountInr, title, whatsapp, customerName };
}

const PRICE_FIELDS = [
  "familyBase3",
  "familySizeStep",
  "familyExtraPerson",
  "petBase",
  "petSizeStep",
  "personPlusBase",
  "personPlusSizeStep",
  "personVehicleBase",
  "personVehicleSizeStep",
  "extraPet",
  "corporateEach",
  "corporateMinQty",
] as const;

/** Admin → Products → Price list: prices for family, pets, person + pet/object, person + vehicle and corporate. */
export async function savePriceListAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const next = {} as PriceList;
  for (const key of PRICE_FIELDS) {
    const raw = String(form.get(key) ?? "").replace(/[₹,\s]/g, "");
    if (!/^\d{1,6}$/.test(raw)) return { error: "Every price must be a whole number of rupees." };
    const n = Number(raw);
    const isStep = key.endsWith("SizeStep") || key === "familyExtraPerson" || key === "extraPet";
    if (key === "corporateMinQty" ? n < 1 || n > 1000 : isStep ? n > 100_000 : n < 1 || n > 500_000) {
      return { error: key === "corporateMinQty" ? "Corporate minimum must be between 1 and 1,000 pieces." : "That price looks too high or zero — please check it." };
    }
    next[key] = n;
  }
  await saveSettings({ priceList: next });
  revalidatePath("/admin/price-list");
  revalidatePath("/admin/orders");
  return { ok: true, message: "Prices saved — the calculator and the studio AI use them now." };
}

// ---------------------------------------------------------------- costs (profit)

/** Admin → Analytics → Profit → "Edit costs" (owner, 20 Nov 2026). */
export async function saveCostsAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const num = (k: string, max: number) => {
    const raw = String(form.get(k) ?? "").trim();
    const n = Number(raw);
    return raw !== "" && Number.isFinite(n) && n >= 0 && n <= max ? n : null;
  };
  const productionPct = num("productionPct", 100);
  const shippingInr = num("shippingInr", 100_000);
  const cashfreeFeePct = num("cashfreeFeePct", 100);
  const usdToInr = num("usdToInr", 1000);
  const monthlyToolsInr = num("monthlyToolsInr", 10_000_000);
  const yearlyToolsInr = num("yearlyToolsInr", 10_000_000);
  if ([productionPct, shippingInr, cashfreeFeePct, usdToInr, monthlyToolsInr, yearlyToolsInr].some((n) => n === null)) {
    return { error: "Each cost must be a number (percent between 0 and 100)." };
  }
  const note = (k: string) => String(form.get(k) ?? "").trim().slice(0, 120);
  await saveSettings({
    costs: {
      productionPct: productionPct!,
      shippingInr: Math.round(shippingInr!),
      cashfreeFeePct: cashfreeFeePct!,
      usdToInr: usdToInr!,
      monthlyToolsInr: Math.round(monthlyToolsInr!),
      monthlyToolsNote: note("monthlyToolsNote"),
      yearlyToolsInr: Math.round(yearlyToolsInr!),
      yearlyToolsNote: note("yearlyToolsNote"),
    },
  });
  revalidatePath("/admin/analytics");
  return { ok: true, message: "Costs saved" };
}

// ---------------------------------------------------------------- customer order emails

/** Turns the automatic order update emails on or off (Admin → Alerts). */
export async function setOrderEmailsAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  await saveOrderEmailsConfig({ enabled: form.get("enabled") === "on" });
  revalidatePath("/admin/alerts");
  return { ok: true, message: "Saved" };
}

/** Sends one sample update email (with made-up order details) to the address typed. */
export async function sendTestOrderEmailAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  if (!emailConfigured()) return { error: "Email isn't connected on this server yet (BREVO_API_KEY)." };
  const to = String(form.get("to") ?? "").trim();
  if (!isEmail(to)) return { error: "Type a valid email address." };
  const kind = ORDER_EMAIL_KINDS.find((k) => k === form.get("kind")) ?? "shipped";
  const s = await getSettings();
  const mail = renderOrderEmail({
    kind,
    brandName: s.brandName || "Yours3D",
    siteUrl: siteBase(),
    orderId: "00000000-0000-4000-8000-000000000000",
    orderNo: "#00000",
    customerName: "Test",
    productName: "Solo figurine (test)",
    amountLabel: formatInr(3499),
    courier: kind === "shipped" || kind === "tracking" ? "DTDC" : null,
    trackingId: kind === "shipped" || kind === "tracking" ? "TEST12345" : null,
    trackUrl: kind === "shipped" || kind === "tracking" ? "https://www.dtdc.com/track-your-shipment/?awb=TEST12345" : null,
    googleReviewUrl: s.googleReviewUrl || null,
    whatsapp: s.whatsapp || null,
  });
  const ok = await sendEmail({ to, ...mail, subject: `[Test] ${mail.subject}`, tags: ["order-test"] }, s.brandName);
  return ok ? { ok: true, message: `Test email sent to ${to}. Check the inbox (and spam).` } : { error: "Brevo didn't accept the email. Check the server log." };
}

/** "Don't count this WiFi" (owner, 19 Dec 2026): Admin → Analytics marks the network this browser is on. */
export async function markThisWifiAction(): Promise<void> {
  await requireAdmin();
  const { ipFromHeaders } = await import("@/lib/ratelimit");
  const { addInternalNetwork } = await import("@/lib/internal-networks");
  await addInternalNetwork(ipFromHeaders(await headers()), `Added ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}`);
  revalidatePath("/admin/analytics");
}

export async function forgetWifiAction(key: string): Promise<void> {
  await requireAdmin();
  const { removeInternalNetwork } = await import("@/lib/internal-networks");
  await removeInternalNetwork(key);
  revalidatePath("/admin/analytics");
}
