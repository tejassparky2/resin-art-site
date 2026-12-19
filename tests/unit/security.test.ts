import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPaymentLink, fetchPaymentLink, razorpayEnabled, verifyWebhookSignature } from "@/lib/razorpay";
import { normalizePhone, waDestination, waLink, formatPhone, slugify } from "@/lib/utils";
import { sniffImageType, fileIdFromUrl } from "@/lib/storage";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

describe("razorpay webhook signature", () => {
  const body = JSON.stringify({ event: "payment_link.paid" });
  const secret = "whsec_test";
  const good = createHmac("sha256", secret).update(body).digest("hex");

  it("accepts a correct signature", () => {
    expect(verifyWebhookSignature(body, good, secret)).toBe(true);
  });
  it("rejects tampered bodies, wrong secrets and empty signatures", () => {
    expect(verifyWebhookSignature(body + " ", good, secret)).toBe(false);
    expect(verifyWebhookSignature(body, good, "other")).toBe(false);
    expect(verifyWebhookSignature(body, "", secret)).toBe(false);
  });
});

describe("razorpay payment links", () => {
  beforeEach(() => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_key";
    process.env.RAZORPAY_KEY_SECRET = "secret";
  });
  afterEach(() => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
  });

  it("is disabled without keys", async () => {
    delete process.env.RAZORPAY_KEY_ID;
    expect(razorpayEnabled()).toBe(false);
    expect(
      await createPaymentLink({ orderId: "o", amountInr: 1, description: "", whatsapp: "9876543210", callbackUrl: "https://x" }),
    ).toBeNull();
  });

  it("creates a link with the documented request shape", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ id: "plink_ABC123", short_url: "https://rzp.io/i/abc", status: "created" }), { status: 200 }),
    );
    const link = await createPaymentLink({
      orderId: "0f8fad5b-d9cb-469f-a165-70867728950e",
      amountInr: 4999,
      description: "Solo figurine · Large",
      customerName: "Asha",
      whatsapp: "9876543210",
      callbackUrl: "https://yours3dindia.com/order/0f8f",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(link).toEqual({ id: "plink_ABC123", shortUrl: "https://rzp.io/i/abc", status: "created" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.razorpay.com/v1/payment_links");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from("rzp_test_key:secret").toString("base64")}`,
    );
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({
      amount: 499900, // paise
      currency: "INR",
      reference_id: "0f8fad5b-d9cb-469f-a165-70867728950e",
      customer: { name: "Asha", contact: "+919876543210" },
      callback_url: "https://yours3dindia.com/order/0f8f",
      callback_method: "get",
    });
  });

  it("returns null (WhatsApp fallback) on API errors", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: { description: "bad" } }), { status: 400 }));
    const link = await createPaymentLink({
      orderId: "o",
      amountInr: 10,
      description: "x",
      whatsapp: "9876543210",
      callbackUrl: "https://x",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(link).toBeNull();
  });

  it("reads link status and the captured payment id", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ status: "paid", payments: [{ payment_id: "pay_1", status: "captured" }] }), { status: 200 }),
    );
    expect(await fetchPaymentLink("plink_ABC123", fetchImpl as unknown as typeof fetch)).toEqual({ status: "paid", paymentId: "pay_1" });
    expect(await fetchPaymentLink("../../evil", fetchImpl as unknown as typeof fetch)).toBeNull();
  });
});

describe("admin session tokens", () => {
  beforeEach(() => {
    process.env.ADMIN_PASSWORD = "correct horse";
  });
  afterEach(() => {
    delete process.env.ADMIN_PASSWORD;
  });

  it("checks passwords and signs/verifies expiring tokens", async () => {
    const { checkPassword, makeSessionToken, verifySessionToken } = await import("@/lib/admin-auth");
    expect(checkPassword("correct horse")).toBe(true);
    expect(checkPassword("wrong")).toBe(false);
    const now = Date.now();
    const token = makeSessionToken(now);
    expect(verifySessionToken(token, now)).toBe(true);
    expect(verifySessionToken(token, now + 31 * 24 * 3600 * 1000)).toBe(false);
    expect(verifySessionToken(token.replace(/.$/, (c) => (c === "a" ? "b" : "a")), now)).toBe(false);
    expect(verifySessionToken(`${now + 1}.${token.split(".")[1]}`, now)).toBe(false);
    process.env.ADMIN_PASSWORD = "changed";
    expect(verifySessionToken(token, now)).toBe(false);
  });

  it("rejects everything when admin is disabled", async () => {
    const { checkPassword, makeSessionToken, verifySessionToken } = await import("@/lib/admin-auth");
    const token = makeSessionToken();
    delete process.env.ADMIN_PASSWORD;
    expect(checkPassword("")).toBe(false);
    expect(verifySessionToken(token)).toBe(false);
  });
});

describe("utils", () => {
  it("normalizes phone numbers", () => {
    expect(normalizePhone("98765 43210")).toBe("9876543210");
    expect(normalizePhone("+91-98765-43210")).toBe("919876543210");
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone(42)).toBeNull();
    expect(waDestination("9876543210")).toBe("919876543210");
    expect(waLink("9876543210", "hi there")).toBe("https://wa.me/919876543210?text=hi%20there");
    expect(formatPhone("919876543210")).toBe("+91 98765 43210");
  });
  it("slugifies product names", () => {
    expect(slugify("Couple Figurine (XL)!")).toBe("couple-figurine-xl");
  });
});

describe("upload validation", () => {
  it("detects real image types from bytes, not names", () => {
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("image/jpeg");
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(sniffImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"))).toBe("image/webp");
    expect(sniffImageType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImageType(Buffer.from("%PDF-1.7"))).toBeNull();
  });
  it("only resolves our own file URLs", () => {
    expect(fileIdFromUrl("/api/files/0f8fad5b-d9cb-469f-a165-70867728950e")).toBe("0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(fileIdFromUrl("/api/files/../../etc/passwd")).toBeNull();
    expect(fileIdFromUrl("https://evil.com/api/files/x")).toBeNull();
  });
});

describe("visitor IP behind Caddy + Cloudflare", async () => {
  const { ipFromHeaders } = await import("@/lib/ratelimit");
  it("prefers X-Real-IP, which Caddy sets from Cloudflare's CF-Connecting-IP", () => {
    const h = new Headers({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "6.6.6.6, 203.0.113.7, 172.70.1.1" });
    expect(ipFromHeaders(h)).toBe("203.0.113.7");
  });
  it("falls back to the first X-Forwarded-For entry, then 'local'", () => {
    expect(ipFromHeaders(new Headers({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" }))).toBe("198.51.100.4");
    expect(ipFromHeaders(new Headers())).toBe("local");
  });
});
