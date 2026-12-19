import { createHmac, timingSafeEqual } from "node:crypto";
import { errStr, log } from "@/lib/log";

/**
 * Cashfree Payment Gateway — Orders API + hosted checkout
 * (https://www.cashfree.com/docs/payments/online/web/redirect).
 *
 * Server: POST /pg/orders gives a payment_session_id; our /order/[id]/pay
 * page opens Cashfree's checkout with it (JS SDK, same tab). Payment status
 * is always confirmed by GET /pg/orders/{id} — never by trusting redirects or
 * webhook bodies. Enabled by CASHFREE_CLIENT_ID + CASHFREE_CLIENT_SECRET;
 * CASHFREE_ENV=sandbox uses the test environment.
 *
 * (Payment Links are a separate Cashfree product that must be approved per
 * account, so the standard gateway is used instead.)
 */
export const CASHFREE_API_VERSION_DEFAULT = "2026-01-01";
export const CASHFREE_SDK_URL = "https://sdk.cashfree.com/js/v3/cashfree.js";

export function cashfreeEnabled(): boolean {
  return Boolean(process.env.CASHFREE_CLIENT_ID && process.env.CASHFREE_CLIENT_SECRET);
}

export function cashfreeMode(): "sandbox" | "production" {
  return process.env.CASHFREE_ENV === "sandbox" ? "sandbox" : "production";
}

export function cashfreeBase(): string {
  return cashfreeMode() === "sandbox" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";
}

function headers(): Record<string, string> {
  return {
    "x-client-id": process.env.CASHFREE_CLIENT_ID ?? "",
    "x-client-secret": process.env.CASHFREE_CLIENT_SECRET ?? "",
    "x-api-version": process.env.CASHFREE_API_VERSION || CASHFREE_API_VERSION_DEFAULT,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

/** Cashfree wants a 10-digit Indian mobile; strip a leading 91 country code. */
export function cashfreePhone(digits: string): string {
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
}

/** order_id: alphanumeric plus - and _ (our UUIDs, optionally with a retry suffix). */
export function isValidCashfreeOrderId(id: string): boolean {
  return /^[A-Za-z0-9_-]{3,45}$/.test(id);
}

export async function createCashfreeOrder(o: {
  cfOrderId: string;
  amountInr: number;
  note: string;
  customerName?: string;
  customerEmail?: string;
  whatsapp: string;
  returnUrl: string;
  notifyUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<{ id: string; sessionId: string } | null> {
  if (!cashfreeEnabled() || !isValidCashfreeOrderId(o.cfOrderId)) return null;
  const phone = cashfreePhone(o.whatsapp);
  const body = {
    order_id: o.cfOrderId,
    order_amount: Math.round(o.amountInr * 100) / 100,
    order_currency: "INR",
    order_note: o.note.slice(0, 200),
    customer_details: {
      customer_id: `cust_${phone}`.slice(0, 50),
      customer_phone: phone,
      ...(o.customerName ? { customer_name: o.customerName.slice(0, 100) } : {}),
      ...(o.customerEmail ? { customer_email: o.customerEmail.slice(0, 100) } : {}),
    },
    order_meta: { return_url: o.returnUrl, notify_url: o.notifyUrl },
  };
  try {
    const res = await (o.fetchImpl ?? fetch)(`${cashfreeBase()}/orders`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { order_id?: string; payment_session_id?: string; message?: string };
    if (!res.ok || !json.payment_session_id) throw new Error(json.message ?? `cashfree ${res.status}`);
    return { id: json.order_id ?? o.cfOrderId, sessionId: json.payment_session_id };
  } catch (err) {
    log("error", "cashfree_create_failed", { orderId: o.cfOrderId, err: errStr(err) });
    return null;
  }
}

/** Order status from Cashfree: ACTIVE | PAID | EXPIRED | TERMINATED | TERMINATION_REQUESTED. */
export async function fetchCashfreeOrder(
  cfOrderId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: string; sessionId?: string; cfOrderRef?: string } | null> {
  if (!cashfreeEnabled() || !isValidCashfreeOrderId(cfOrderId)) return null;
  try {
    const res = await fetchImpl(`${cashfreeBase()}/orders/${encodeURIComponent(cfOrderId)}`, {
      headers: headers(),
      cache: "no-store",
    });
    const json = (await res.json()) as { order_status?: string; payment_session_id?: string; cf_order_id?: string | number; message?: string };
    if (!res.ok) throw new Error(json.message ?? `cashfree ${res.status}`);
    return {
      status: json.order_status ?? "UNKNOWN",
      sessionId: json.payment_session_id,
      cfOrderRef: json.cf_order_id ? String(json.cf_order_id) : undefined,
    };
  } catch (err) {
    log("error", "cashfree_fetch_failed", { orderId: cfOrderId, err: errStr(err) });
    return null;
  }
}

/** x-webhook-signature = base64(HMAC-SHA256(timestamp + rawBody, clientSecret)). */
export function verifyCashfreeSignature(rawBody: string, timestamp: string, signature: string, secret: string): boolean {
  if (!rawBody || !timestamp || !signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(timestamp + rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The Cashfree order id in a webhook body (PG: data.order.order_id; legacy link: data.link_id). */
export function orderIdFromWebhook(rawBody: string): string | null {
  try {
    const json = JSON.parse(rawBody) as { data?: { order?: { order_id?: unknown }; link_id?: unknown } };
    const id = json.data?.order?.order_id ?? json.data?.link_id;
    if (typeof id === "string") return id;
  } catch {
    // not JSON — try form data below
  }
  const form = new URLSearchParams(rawBody);
  return form.get("orderId") || form.get("order_id") || null;
}
