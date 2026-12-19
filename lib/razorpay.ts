import { createHmac, timingSafeEqual } from "node:crypto";
import { errStr, log } from "@/lib/log";

/**
 * Razorpay Payment Links (https://razorpay.com/docs/api/payments/payment-links/).
 * Switched on by setting RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET; without them
 * orders stay on the WhatsApp path. Payment status is confirmed either by the
 * `payment_link.paid` webhook or by re-fetching the link from Razorpay's API —
 * never by trusting redirect query parameters.
 */
const API = "https://api.razorpay.com/v1";

export function razorpayEnabled(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function authHeader(): string {
  const token = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
  ).toString("base64");
  return `Basic ${token}`;
}

export type PaymentLink = { id: string; shortUrl: string; status: string };

export async function createPaymentLink(o: {
  orderId: string;
  amountInr: number;
  description: string;
  customerName?: string;
  whatsapp: string;
  callbackUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<PaymentLink | null> {
  if (!razorpayEnabled()) return null;
  const contact = o.whatsapp.length === 10 ? `+91${o.whatsapp}` : `+${o.whatsapp}`;
  const body = {
    amount: Math.round(o.amountInr * 100),
    currency: "INR",
    accept_partial: false,
    // reference_id max 40 chars; a UUID is 36.
    reference_id: o.orderId,
    description: o.description.slice(0, 2048),
    customer: { ...(o.customerName ? { name: o.customerName } : {}), contact },
    notify: { sms: false, email: false },
    reminder_enable: false,
    notes: { order_id: o.orderId },
    callback_url: o.callbackUrl,
    callback_method: "get",
  };
  try {
    const res = await (o.fetchImpl ?? fetch)(`${API}/payment_links`, {
      method: "POST",
      headers: { Authorization: authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as {
      id?: string;
      short_url?: string;
      status?: string;
      error?: { description?: string };
    };
    if (!res.ok || !json.id || !json.short_url) {
      throw new Error(json.error?.description ?? `razorpay ${res.status}`);
    }
    return { id: json.id, shortUrl: json.short_url, status: json.status ?? "created" };
  } catch (err) {
    log("error", "razorpay_create_failed", { orderId: o.orderId, err: errStr(err) });
    return null;
  }
}

/** Authoritative link status from Razorpay (created | partially_paid | paid | expired | cancelled). */
export async function fetchPaymentLink(
  linkId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: string; paymentId?: string } | null> {
  if (!razorpayEnabled() || !/^plink_[A-Za-z0-9]+$/.test(linkId)) return null;
  try {
    const res = await fetchImpl(`${API}/payment_links/${linkId}`, {
      headers: { Authorization: authHeader() },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`razorpay ${res.status}`);
    const json = (await res.json()) as {
      status?: string;
      payments?: { payment_id?: string; status?: string }[] | null;
    };
    const captured = json.payments?.find((p) => p.status === "captured");
    return { status: json.status ?? "unknown", paymentId: captured?.payment_id };
  } catch (err) {
    log("error", "razorpay_fetch_failed", { linkId, err: errStr(err) });
    return null;
  }
}

/** X-Razorpay-Signature = hex HMAC-SHA256 of the raw body with the webhook secret. */
export function verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
