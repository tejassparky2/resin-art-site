import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-paybrowser-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

vi.mock("@/lib/alerts", () => ({ notifyOwner: vi.fn(async () => {}) }));
vi.mock("@/lib/meta", () => ({ sendMetaEvent: vi.fn(async () => true), purchaseEventId: (id: string) => `purchase-${id}` }));
vi.mock("@/lib/google-analytics", () => ({ reportPurchaseToGoogle: vi.fn(async () => "skipped") }));

const { createOrder, getOrder, markOrderPaid } = await import("@/lib/data/orders");
const { getDb } = await import("@/lib/db/client");
const { sessions, analyticsEvents } = await import("@/lib/db/schema");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const ago = (min: number) => new Date(Date.now() - min * 60_000);
const event = (visitorId: string, p: string, ts: Date) => ({
  id: crypto.randomUUID(), ts, visitorId, sessionId: "x", name: "page_view", path: p, source: "Direct", medium: "direct", landing: p, device: "mobile",
});
const customOrder = (id: string, whatsapp: string) =>
  createOrder({
    id, source: "custom", sessionId: null, imageUrl: "/brand/mark.svg", productId: "couple-figurine", productName: "Couple figurine",
    sizeId: "18cm", sizeLabel: "Large · 18 cm", priceInr: 7999, whatsapp, status: "awaiting_payment",
    attribution: { source: "Direct", medium: "direct", landing: `/order/${id}/pay`, at: ago(10).toISOString(), city: "Anekal" },
  });

describe("source through the browser that paid (owner, 8 Dec 2026: order #00036 showed Unknown)", () => {
  it("a payment link made out to another number gets the Google source of the chats the paying phone opened", async () => {
    const db = await getDb();
    const googleChat = crypto.randomUUID();
    const phoneChat = crypto.randomUUID();
    // From Google on a laptop, left number A in the studio…
    await db.insert(sessions).values({ id: googleChat, customerWhatsapp: "9000011111", createdAt: ago(150), attribution: { source: "Google", medium: "search", landing: "/3d-miniature-bangalore", at: ago(150).toISOString() } });
    // …then on their phone (no referrer, "Direct"), same number A.
    await db.insert(sessions).values({ id: phoneChat, customerWhatsapp: "+91 90000 11111", createdAt: ago(100), attribution: { source: "Direct", medium: "direct", landing: "/products/solo-figurine", at: ago(100).toISOString() } });
    // The payment link is made out to number B; the same phone opens it and the chat.
    const id = crypto.randomUUID();
    await customOrder(id, "919888822222");
    const phone = crypto.randomUUID();
    await db.insert(analyticsEvents).values([event(phone, `/s/${phoneChat}`, ago(99)), event(phone, `/order/${id}/pay`, ago(5))]);

    await markOrderPaid(id, "cf_1");
    const order = await getOrder(id);
    expect(order?.attribution).toMatchObject({ source: "Google", medium: "search", landing: "/3d-miniature-bangalore", matched: "device", city: "Anekal" });
  }, 60_000);

  it("a staff phone that opened chats of several customers is not used", async () => {
    const db = await getDb();
    const a = crypto.randomUUID();
    const b = crypto.randomUUID();
    await db.insert(sessions).values({ id: a, customerWhatsapp: "9000033333", createdAt: ago(60), attribution: { source: "ChatGPT", medium: "ai", landing: "/", at: ago(60).toISOString() } });
    await db.insert(sessions).values({ id: b, customerWhatsapp: "9000044444", createdAt: ago(50), attribution: { source: "Google", medium: "search", landing: "/", at: ago(50).toISOString() } });
    const id = crypto.randomUUID();
    await customOrder(id, "919888855555");
    const staff = crypto.randomUUID();
    await db.insert(analyticsEvents).values([event(staff, `/s/${a}`, ago(40)), event(staff, `/s/${b}`, ago(30)), event(staff, `/order/${id}/pay`, ago(5))]);

    await markOrderPaid(id, "cf_2");
    expect((await getOrder(id))?.attribution?.source).toBe("Direct");
  }, 60_000);
});
