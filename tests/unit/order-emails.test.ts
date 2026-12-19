import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderOrderEmail, type OrderEmailData } from "@/lib/order-email-templates";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-mail-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;
process.env.BREVO_API_KEY = "test-key";
process.env.SITE_URL = "https://yours3dindia.com";

vi.mock("@/lib/alerts", () => ({ notifyOwner: vi.fn(async () => {}) }));
vi.mock("@/lib/meta", () => ({ sendMetaEvent: vi.fn(async () => true), purchaseEventId: (id: string) => `purchase-${id}` }));

const { createOrder, getOrder, markOrderPaid, updateOrder } = await import("@/lib/data/orders");
const { saveOrderEmailsConfig, sendOrderEmail } = await import("@/lib/order-emails");

const sent: { to: string; subject: string; text: string; tags: string[] }[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  if (String(url).startsWith("https://api.brevo.com/")) {
    const body = JSON.parse(String(init?.body));
    sent.push({ to: body.to[0].email, subject: body.subject, text: body.textContent, tags: body.tags });
    return new Response(JSON.stringify({ messageId: "x" }), { status: 201 });
  }
  return realFetch(url, init);
}) as typeof fetch;

afterAll(() => {
  globalThis.fetch = realFetch;
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const flush = () => new Promise((r) => setTimeout(r, 400));
/** Emails go out in the background: wait until n have arrived, then a little longer for any extra. */
const waitFor = async (n: number) => {
  await vi.waitFor(() => expect(sent.length).toBeGreaterThanOrEqual(n), { timeout: 8000, interval: 50 });
  await flush();
};

async function newOrder(email: string | null) {
  const id = crypto.randomUUID();
  await createOrder({
    id,
    source: "shop",
    sessionId: null,
    imageUrl: "/brand/mark.svg",
    productId: "solo-figurine",
    productName: "Solo figurine",
    sizeId: "15cm",
    sizeLabel: "Standard · 15 cm",
    priceInr: 3499,
    whatsapp: "919876543210",
    status: "awaiting_payment",
    shipping: { name: "Asha Rao", phone: "9876543210", email: email ?? "", line1: "1 MG Road", city: "Bengaluru", state: "Karnataka", pincode: "560001" },
  } as Parameters<typeof createOrder>[0]);
  return id;
}

describe("order update emails", () => {
  beforeEach(() => {
    sent.length = 0;
  });

  it("emails once at each step: paid, printing, shipped with tracking, delivered", { timeout: 30_000 }, async () => {
    const id = await newOrder("asha@example.com");
    await Promise.all([markOrderPaid(id, "cf_1"), markOrderPaid(id, "cf_1")]);
    await waitFor(1);
    await updateOrder(id, { status: "in_production" });
    await waitFor(2);
    await updateOrder(id, { status: "in_production" }); // saved again: no second email
    await updateOrder(id, { status: "shipped", courier: "DTDC", trackingId: "D12345678" });
    await waitFor(3);
    await updateOrder(id, { trackingId: "D12345678" }); // already in the shipped email
    await updateOrder(id, { status: "delivered" });
    await waitFor(4);
    expect(sent.map((m) => m.tags[0])).toEqual(["order-paid", "order-in_production", "order-shipped", "order-delivered"]);
    expect(sent.every((m) => m.to === "asha@example.com")).toBe(true);
    const shipped = sent[2]!;
    expect(shipped.text).toContain("Courier: DTDC");
    expect(shipped.text).toContain("Tracking number: D12345678");
    expect(shipped.text).toContain("https://www.dtdc.com/track-your-shipment/?awb=D12345678");
    expect(sent[0]!.text).toContain("Hi Asha,");
    expect(sent[0]!.text).toContain(`https://yours3dindia.com/order/${id}`);
    expect(Object.keys((await getOrder(id))!.emailsSent).sort()).toEqual(["delivered", "in_production", "paid", "shipped", "tracking"]);
  });

  it("sends the tracking number later when it shipped without one", { timeout: 20_000 }, async () => {
    const id = await newOrder("asha@example.com");
    await updateOrder(id, { status: "shipped" });
    await waitFor(1);
    expect(sent[0]!.text).toContain("We'll send the tracking number");
    await updateOrder(id, { courier: "Blue Dart", trackingId: "BD998877" });
    await waitFor(2);
    expect(sent.map((m) => m.tags[0])).toEqual(["order-shipped", "order-tracking"]);
    expect(sent[1]!.text).toContain("Tracking number: BD998877");
  });

  it("sends nothing without an email address, or when switched off", async () => {
    const noEmail = await newOrder(null);
    await updateOrder(noEmail, { status: "in_production" });
    await saveOrderEmailsConfig({ enabled: false });
    const off = await newOrder("asha@example.com");
    expect(await sendOrderEmail(off, "in_production")).toBe(false);
    await saveOrderEmailsConfig({ enabled: true });
    await flush();
    expect(sent).toEqual([]);
  });
});

describe("renderOrderEmail", () => {
  const base: OrderEmailData = {
    kind: "delivered",
    brandName: "Yours3D",
    siteUrl: "https://yours3dindia.com",
    orderId: "abc",
    orderNo: "#00042",
    customerName: "<b>Ravi</b> K",
    productName: "Couple figurine",
    googleReviewUrl: "https://g.page/r/x/review",
    whatsapp: "919164748401",
  };

  it("asks for a review when delivered, and escapes names", () => {
    const m = renderOrderEmail(base);
    expect(m.subject).toBe("Your Yours3D order #00042 has been delivered");
    expect(m.text).toContain("https://yours3dindia.com/order/abc#review");
    expect(m.text).toContain("https://g.page/r/x/review");
    expect(m.text).toContain("+919164748401");
    expect(m.html).not.toContain("<b>Ravi</b>");
  });

  it("asks the customer to add us to their Google favorites when delivered only", () => {
    const fav = "https://www.google.com/preferences/favorites?q=yours3dindia.com";
    expect(renderOrderEmail(base).html).toContain(fav);
    expect(renderOrderEmail(base).text).toContain("Add us to your Google favorites");
    expect(renderOrderEmail({ ...base, kind: "shipped" }).text).not.toContain(fav);
  });

  it("shares the customer's referral code in the delivered email only, when referrals are on", () => {
    const on = renderOrderEmail({ ...base, referral: { code: "Y3D00042", rewardInr: 300 } });
    expect(on.text).toContain("Give ₹300, get ₹300: share your code Y3D00042");
    expect(on.html).toContain("Y3D00042");
    expect(renderOrderEmail({ ...base, referral: { code: "Y3D00042", rewardInr: 0 } }).text).not.toContain("Y3D00042");
    expect(renderOrderEmail({ ...base, kind: "shipped", referral: { code: "Y3D00042", rewardInr: 300 } }).text).not.toContain("Y3D00042");
  });

  it("promises no dates or prices that aren't on the order", () => {
    for (const kind of ["paid", "in_production", "shipped", "tracking", "delivered"] as const) {
      const m = renderOrderEmail({ ...base, kind, customerName: "Ravi" });
      expect(m.text).not.toMatch(/\b\d+\s*(days?|hours?)\b/i);
      expect(m.text).not.toMatch(/₹/);
    }
  });
});
