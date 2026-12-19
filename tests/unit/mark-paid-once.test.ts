import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-paid-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const notifyOwner = vi.fn(async () => {});
const sendMetaEvent = vi.fn(async () => true);
vi.mock("@/lib/alerts", () => ({ notifyOwner }));
vi.mock("@/lib/meta", () => ({ sendMetaEvent, purchaseEventId: (id: string) => `purchase-${id}` }));

const { createOrder, getOrder, markOrderPaid } = await import("@/lib/data/orders");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

describe("markOrderPaid", () => {
  it("sends one 'Payment received' when the webhook and the order page confirm at the same moment (order #00017)", async () => {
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
      priceInr: 4499,
      whatsapp: "919876543210",
      status: "awaiting_payment",
    });

    await Promise.all([markOrderPaid(id, "cf_payment_1"), markOrderPaid(id, "cf_payment_1"), markOrderPaid(id)]);

    expect(notifyOwner).toHaveBeenCalledTimes(1);
    expect(sendMetaEvent).toHaveBeenCalledTimes(1);
    const order = await getOrder(id);
    expect(order?.status).toBe("paid");
    expect(order?.paidAt).toBeTruthy();
    expect(order?.paymentId).toBe("cf_payment_1");

    // A later confirmation (e.g. the customer reloads the order page) stays quiet.
    await markOrderPaid(id, "cf_payment_1");
    expect(notifyOwner).toHaveBeenCalledTimes(1);
  }, 60_000);
});

describe("ad credit by WhatsApp number (ad click in one app, order in another browser)", () => {
  const AD = { source: "Google Ads", landing: "/studio", at: new Date(Date.now() - 3_600_000).toISOString(), term: "3d printed figurines from photo" };

  it("a new shop order picks up the ad the same number came from in a studio chat", async () => {
    const { getDb } = await import("@/lib/db/client");
    const { sessions } = await import("@/lib/db/schema");
    const db = await getDb();
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "9449667051", attribution: { source: "Google Ads", medium: "ad", landing: "/studio", at: AD.at, ad: AD } });

    const id = crypto.randomUUID();
    await createOrder({
      id, source: "shop", sessionId: null, imageUrl: "/brand/mark.svg", productId: "solo-figurine", productName: "Solo figurine",
      sizeId: "15cm", sizeLabel: "Standard · 15 cm", priceInr: 4499, whatsapp: "919449667051", status: "awaiting_payment",
      attribution: { source: "Google", medium: "search", landing: "/products/solo-figurine", at: new Date().toISOString() },
    });
    const order = await getOrder(id);
    expect(order?.attribution?.source).toBe("Google"); // first touch kept
    expect(order?.attribution?.ad).toMatchObject({ source: "Google Ads", term: "3d printed figurines from photo", via: "phone" });
  }, 60_000);

  it("the one-time correction credits an existing order like #00017, and only ads from before the order", async () => {
    const { readFileSync } = await import("node:fs");
    const { sql } = await import("drizzle-orm");
    const { getDb } = await import("@/lib/db/client");
    const { sessions, orders } = await import("@/lib/db/schema");
    const db = await getDb();
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "+91 90000 11111", attribution: { source: "Google Ads", medium: "ad", landing: "/studio", at: AD.at, ad: AD } });
    // Inserted directly (as old orders were), so no credit yet.
    const old = crypto.randomUUID();
    await db.insert(orders).values({
      id: old, source: "shop", imageUrl: "/brand/mark.svg", productId: "solo-figurine", productName: "Solo figurine", sizeId: "15cm",
      sizeLabel: "Standard · 15 cm", priceInr: 4499, whatsapp: "9000011111", status: "paid",
      attribution: { source: "Google", medium: "search", landing: "/", at: new Date().toISOString(), matched: "device" },
    });
    // An order placed BEFORE the ad click must not be credited.
    const earlier = crypto.randomUUID();
    await db.insert(orders).values({
      id: earlier, source: "shop", imageUrl: "/brand/mark.svg", productId: "solo-figurine", productName: "Solo figurine", sizeId: "13cm",
      sizeLabel: "Small · 13 cm", priceInr: 3499, whatsapp: "9000011111", status: "paid", createdAt: new Date(Date.now() - 86_400_000),
    });
    await db.execute(sql.raw(readFileSync("drizzle/0017_ad_credit_by_phone.sql", "utf8")));
    expect((await getOrder(old))?.attribution?.ad).toMatchObject({ source: "Google Ads", via: "phone" });
    expect((await getOrder(old))?.attribution?.source).toBe("Google");
    expect((await getOrder(earlier))?.attribution?.ad).toBeUndefined();
  }, 60_000);
});

describe("source by WhatsApp number (found us on ChatGPT, paid from another browser — order #00018)", () => {
  const CHATGPT = { source: "ChatGPT", medium: "ai", referrer: "chatgpt.com", landing: "/", at: new Date(Date.now() - 2 * 86_400_000).toISOString(), city: "Bengaluru" };
  const base = { source: "shop" as const, sessionId: null, imageUrl: "/brand/mark.svg", productId: "solo-figurine", productName: "Solo figurine", sizeId: "13cm", sizeLabel: "Small · 13 cm", priceInr: 3499, status: "awaiting_payment" as const };

  it("a shop order whose own visit says nothing gets the source of the studio chat with the same number", async () => {
    const { getDb } = await import("@/lib/db/client");
    const { sessions } = await import("@/lib/db/schema");
    const db = await getDb();
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "9513000001", attribution: CHATGPT, createdAt: new Date(Date.now() - 2 * 86_400_000) });

    const unknown = crypto.randomUUID();
    await createOrder({ ...base, id: unknown, whatsapp: "+91 95130 00001", attribution: { source: "Direct", medium: "direct", landing: "/products/solo-figurine", at: new Date().toISOString(), city: "Bengaluru" } });
    expect((await getOrder(unknown))?.attribution).toMatchObject({ source: "ChatGPT", medium: "ai", matched: "phone", city: "Bengaluru" });

    // No cookie at all: same.
    const none = crypto.randomUUID();
    await createOrder({ ...base, id: none, whatsapp: "919513000001" });
    expect((await getOrder(none))?.attribution).toMatchObject({ source: "ChatGPT", matched: "phone" });

    // A visit that arrived from somewhere else BEFORE the chat keeps its own source.
    const earlier = crypto.randomUUID();
    await createOrder({ ...base, id: earlier, whatsapp: "9513000001", attribution: { source: "Instagram", medium: "social", landing: "/", at: new Date(Date.now() - 3 * 86_400_000).toISOString() } });
    expect((await getOrder(earlier))?.attribution?.source).toBe("Instagram");
    expect((await getOrder(earlier))?.attribution?.matched).toBeUndefined();
  }, 60_000);

  it("first touch wins: ChatGPT studio chat, then a Google search in another browser, then paid (order #00027)", async () => {
    const { getDb } = await import("@/lib/db/client");
    const { sessions } = await import("@/lib/db/schema");
    const db = await getDb();
    const chatAt = Date.now() - 60 * 60_000;
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "9513000004", attribution: { ...CHATGPT, at: new Date(chatAt).toISOString(), city: "Jammu" }, createdAt: new Date(chatAt) });

    const later = crypto.randomUUID();
    const googleAt = new Date(chatAt + 9 * 60_000).toISOString();
    await createOrder({ ...base, id: later, whatsapp: "+91 95130 00004", attribution: { source: "Google", medium: "search", referrer: "google.com", landing: "/", at: googleAt, city: "Pune" } });
    expect((await getOrder(later))?.attribution).toMatchObject({ source: "ChatGPT", medium: "ai", matched: "phone", city: "Pune" });

    // A later Google Ads click keeps its ad credit next to the ChatGPT first touch.
    const adOrder = crypto.randomUUID();
    await createOrder({ ...base, id: adOrder, whatsapp: "9513000004", attribution: { source: "Google Ads", medium: "ad", landing: "/studio", at: googleAt, campaign: "studio" } });
    const a = (await getOrder(adOrder))?.attribution;
    expect(a).toMatchObject({ source: "ChatGPT", matched: "phone" });
    expect(a?.ad).toMatchObject({ source: "Google Ads", campaign: "studio" });
  }, 60_000);

  it("0023 moves past orders to the earlier source of the same number, and nothing else", async () => {
    const { readFileSync } = await import("node:fs");
    const { sql } = await import("drizzle-orm");
    const { getDb } = await import("@/lib/db/client");
    const { sessions, orders } = await import("@/lib/db/schema");
    const db = await getDb();
    const now = Date.now();
    const iso = (ms: number) => new Date(ms).toISOString();
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "9513000005", attribution: { ...CHATGPT, at: iso(now - 7_200_000) }, createdAt: new Date(now - 7_200_000) });
    const fixMe = crypto.randomUUID();
    await db.insert(orders).values({ ...base, id: fixMe, whatsapp: "9513000005", status: "paid", paidAt: new Date(now - 3_600_000), createdAt: new Date(now - 3_600_000), attribution: { source: "Google", medium: "search", landing: "/", at: iso(now - 6_000_000), city: "Pune" } });
    // Arrived on Instagram before the chat: stays.
    const keep = crypto.randomUUID();
    await db.insert(orders).values({ ...base, id: keep, whatsapp: "9513000005", status: "paid", createdAt: new Date(now - 3_000_000), attribution: { source: "Instagram", medium: "social", landing: "/", at: iso(now - 9_000_000) } });
    // Own visit was a paid ad: left to the ad credit.
    const ad = crypto.randomUUID();
    await db.insert(orders).values({ ...base, id: ad, whatsapp: "9513000005", status: "paid", createdAt: new Date(now - 2_000_000), attribution: { source: "Google Ads", medium: "ad", landing: "/", at: iso(now - 2_000_000) } });

    await db.execute(sql.raw(readFileSync("drizzle/0023_first_touch_by_phone.sql", "utf8")));
    expect((await getOrder(fixMe))?.attribution).toMatchObject({ source: "ChatGPT", medium: "ai", matched: "phone", city: "Pune" });
    expect((await getOrder(keep))?.attribution?.source).toBe("Instagram");
    expect((await getOrder(ad))?.attribution?.source).toBe("Google Ads");
  }, 60_000);

  it("the one-time correction fixes past 'Unknown' orders, only from chats before the order, never unopened payment links", async () => {
    const { readFileSync } = await import("node:fs");
    const { sql } = await import("drizzle-orm");
    const { getDb } = await import("@/lib/db/client");
    const { sessions, orders } = await import("@/lib/db/schema");
    const db = await getDb();
    const now = Date.now();
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "9513000002", attribution: CHATGPT, createdAt: new Date(now - 2 * 86_400_000) });
    // A later chat from Google must not win over the first source.
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "9513000002", attribution: { source: "Google", medium: "search", landing: "/", at: new Date(now - 86_400_000).toISOString() }, createdAt: new Date(now - 86_400_000) });
    // Only a chat AFTER this number's order: no credit.
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: "9513000003", attribution: CHATGPT, createdAt: new Date(now) });

    const paidUnknown = crypto.randomUUID();
    await db.insert(orders).values({ ...base, id: paidUnknown, whatsapp: "+91 95130 00002", status: "paid", paidAt: new Date(now - 3_600_000), createdAt: new Date(now - 3_600_000), attribution: { source: "Direct", medium: "direct", landing: "/", at: new Date(now - 3_600_000).toISOString(), city: "Mysuru", ad: { source: "Google Ads", landing: "/studio", at: new Date(now - 7_200_000).toISOString() } } });
    const tooEarly = crypto.randomUUID();
    await db.insert(orders).values({ ...base, id: tooEarly, whatsapp: "9513000003", status: "paid", createdAt: new Date(now - 3_600_000) });
    const unopenedLink = crypto.randomUUID();
    await db.insert(orders).values({ ...base, id: unopenedLink, source: "custom", whatsapp: "9513000002", createdAt: new Date(now - 60_000) });

    await db.execute(sql.raw(readFileSync("drizzle/0018_source_by_phone.sql", "utf8")));
    const fixed = (await getOrder(paidUnknown))?.attribution;
    expect(fixed).toMatchObject({ source: "ChatGPT", medium: "ai", matched: "phone", city: "Mysuru" });
    expect(fixed?.ad).toMatchObject({ source: "Google Ads" }); // its own ad click is kept
    expect((await getOrder(tooEarly))?.attribution ?? null).toBeNull();
    expect((await getOrder(unopenedLink))?.attribution ?? null).toBeNull();
  }, 60_000);

  it("the 12 Nov re-run (0022) is the very same statement as the tested 0018", async () => {
    const { readFileSync } = await import("node:fs");
    const statement = (file: string) =>
      readFileSync(`drizzle/${file}`, "utf8")
        .split(/\r?\n/)
        .filter((l) => !l.startsWith("--"))
        .join("\n")
        .trim();
    expect(statement("0022_source_by_phone_again.sql")).toBe(statement("0018_source_by_phone.sql"));
    expect(statement("0022_source_by_phone_again.sql")).toContain('UPDATE "orders"');
  });
});
