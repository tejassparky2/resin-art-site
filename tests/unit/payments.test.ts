import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cashfreeMode,
  cashfreePhone,
  createCashfreeOrder,
  fetchCashfreeOrder,
  isValidCashfreeOrderId,
  orderIdFromWebhook,
  verifyCashfreeSignature,
} from "@/lib/cashfree";
import { paymentProvider } from "@/lib/payments";

const ENV_KEYS = ["CASHFREE_CLIENT_ID", "CASHFREE_CLIENT_SECRET", "CASHFREE_ENV", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "PAYMENT_PROVIDER"];
const clearEnv = () => ENV_KEYS.forEach((k) => delete process.env[k]);
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("cashfree gateway orders", () => {
  beforeEach(() => {
    clearEnv();
    process.env.CASHFREE_CLIENT_ID = "cf_app_id";
    process.env.CASHFREE_CLIENT_SECRET = "cf_secret";
  });
  afterEach(clearEnv);

  it("creates an order with the documented request shape and returns its payment session", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ cf_order_id: "2149460581", order_id: ID, order_status: "ACTIVE", payment_session_id: "session_abc" }), { status: 200 }),
    );
    const order = await createCashfreeOrder({
      cfOrderId: ID,
      amountInr: 4999,
      note: "Solo figurine · Standard",
      customerName: "Asha",
      customerEmail: "asha@example.com",
      whatsapp: "919876543210",
      returnUrl: "https://yours3dindia.com/order/0f8f",
      notifyUrl: "https://yours3dindia.com/api/webhooks/cashfree",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(order).toEqual({ id: ID, sessionId: "session_abc" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.cashfree.com/pg/orders");
    const h = init.headers as Record<string, string>;
    expect(h["x-client-id"]).toBe("cf_app_id");
    expect(h["x-client-secret"]).toBe("cf_secret");
    expect(h["x-api-version"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(JSON.parse(String(init.body))).toMatchObject({
      order_id: ID,
      order_amount: 4999,
      order_currency: "INR",
      customer_details: { customer_id: "cust_9876543210", customer_phone: "9876543210", customer_name: "Asha", customer_email: "asha@example.com" },
      order_meta: {
        return_url: "https://yours3dindia.com/order/0f8f",
        notify_url: "https://yours3dindia.com/api/webhooks/cashfree",
      },
    });
  });

  it("uses the sandbox when CASHFREE_ENV=sandbox and reads the order status", async () => {
    process.env.CASHFREE_ENV = "sandbox";
    expect(cashfreeMode()).toBe("sandbox");
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ order_status: "PAID", cf_order_id: 7, payment_session_id: "s" }), { status: 200 }));
    expect(await fetchCashfreeOrder("order-1", fetchImpl as unknown as typeof fetch)).toEqual({ status: "PAID", sessionId: "s", cfOrderRef: "7" });
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe("https://sandbox.cashfree.com/pg/orders/order-1");
  });

  it("falls back (null) on API errors — e.g. a product not enabled — and rejects unsafe ids", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ message: "authentication Failed" }), { status: 401 }));
    expect(
      await createCashfreeOrder({ cfOrderId: "o12", amountInr: 1, note: "x", whatsapp: "9876543210", returnUrl: "https://x", notifyUrl: "https://x", fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).toBeNull();
    expect(await fetchCashfreeOrder("../../admin", fetchImpl as unknown as typeof fetch)).toBeNull();
    expect(isValidCashfreeOrderId("a".repeat(46))).toBe(false);
    expect(isValidCashfreeOrderId(`${ID}-r2`)).toBe(true);
  });

  it("verifies webhook signatures (base64 HMAC of timestamp + body)", () => {
    const body = JSON.stringify({ data: { order: { order_id: "abc" }, payment: { payment_status: "SUCCESS" } }, type: "PAYMENT_SUCCESS_WEBHOOK" });
    const ts = "1727265600000";
    const sig = createHmac("sha256", "cf_secret").update(ts + body).digest("base64");
    expect(verifyCashfreeSignature(body, ts, sig, "cf_secret")).toBe(true);
    expect(verifyCashfreeSignature(body + " ", ts, sig, "cf_secret")).toBe(false);
    expect(verifyCashfreeSignature(body, "1", sig, "cf_secret")).toBe(false);
    expect(verifyCashfreeSignature(body, ts, sig, "other")).toBe(false);
    expect(verifyCashfreeSignature(body, ts, "", "cf_secret")).toBe(false);
  });

  it("finds the order id in gateway, legacy link and form webhook bodies", () => {
    expect(orderIdFromWebhook(JSON.stringify({ data: { order: { order_id: "O1" } } }))).toBe("O1");
    expect(orderIdFromWebhook(JSON.stringify({ data: { link_id: "L1" } }))).toBe("L1");
    expect(orderIdFromWebhook("orderId=O2&txStatus=SUCCESS")).toBe("O2");
    expect(orderIdFromWebhook("{}")).toBeNull();
  });

  it("normalizes Indian numbers to 10 digits", () => {
    expect(cashfreePhone("919876543210")).toBe("9876543210");
    expect(cashfreePhone("9876543210")).toBe("9876543210");
    expect(cashfreePhone("447700900123")).toBe("447700900123");
  });
});

describe("payment provider selection", () => {
  beforeEach(clearEnv);
  afterEach(clearEnv);

  it("prefers Cashfree, then Razorpay, else WhatsApp", () => {
    expect(paymentProvider()).toBeNull();
    process.env.RAZORPAY_KEY_ID = "k";
    process.env.RAZORPAY_KEY_SECRET = "s";
    expect(paymentProvider()).toBe("razorpay");
    process.env.CASHFREE_CLIENT_ID = "c";
    process.env.CASHFREE_CLIENT_SECRET = "s";
    expect(paymentProvider()).toBe("cashfree");
    process.env.PAYMENT_PROVIDER = "razorpay";
    expect(paymentProvider()).toBe("razorpay");
    process.env.PAYMENT_PROVIDER = "whatsapp";
    expect(paymentProvider()).toBeNull();
  });
});
