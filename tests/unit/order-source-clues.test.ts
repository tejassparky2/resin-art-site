import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-ordersource-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

vi.mock("@/lib/alerts", () => ({ notifyOwner: vi.fn(async () => {}) }));
vi.mock("@/lib/meta", () => ({ sendMetaEvent: vi.fn(async () => true), purchaseEventId: (id: string) => `purchase-${id}` }));
vi.mock("@/lib/google-analytics", () => ({ reportPurchaseToGoogle: vi.fn(async () => "skipped") }));

const { createOrder, getOrder, markOrderPaid } = await import("@/lib/data/orders");
const { chooseOrderSource, nameKey, netKey, orderFileIds, refreshOrderSource } = await import("@/lib/data/order-source");
const { getDb } = await import("@/lib/db/client");
const { sessions, analyticsEvents, files } = await import("@/lib/db/schema");
const { describeSource } = await import("@/lib/attribution");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const ago = (min: number) => new Date(Date.now() - min * 60_000);
const iso = (min: number) => ago(min).toISOString();
const direct = (landing: string, min = 5) => ({ source: "Direct", medium: "direct", landing, at: iso(min) });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
let phoneSeq = 9100000000;
const nextPhone = () => String(phoneSeq++);
const event = (visitorId: string, p: string, ts: Date, extra: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(), ts, visitorId, sessionId: "x", name: "page_view", path: p, source: "Direct", medium: "direct", landing: p, device: "mobile", ...extra,
});
const shopOrder = (id: string, extra: Record<string, unknown> = {}) =>
  createOrder({
    id, source: "shop", sessionId: null, imageUrl: "/brand/mark.svg", productId: "solo-figurine", productName: "Solo figurine",
    sizeId: "13cm", sizeLabel: "Small · 13 cm", priceInr: 3499, whatsapp: nextPhone(), status: "awaiting_payment",
    attribution: direct("/products/solo-figurine"), ...extra,
  });
const customOrder = (id: string, whatsapp: string, extra: Record<string, unknown> = {}) =>
  createOrder({
    id, source: "custom", sessionId: null, imageUrl: "/brand/mark.svg", productId: "couple-figurine", productName: "Couple figurine",
    sizeId: "18cm", sizeLabel: "Large · 18 cm", priceInr: 7999, whatsapp, status: "awaiting_payment",
    attribution: direct(`/order/${id}/pay`), ...extra,
  });

describe("order source from every clue (owner, 8 Dec 2026: 'use ip browser number name same photo everything')", () => {
  it("the same email as a ChatGPT studio chat", async () => {
    const db = await getDb();
    await db.insert(sessions).values({ id: crypto.randomUUID(), createdAt: ago(300), shipping: { line1: "x", line2: "", city: "Pune", state: "MH", pincode: "411001", email: "Asha@Example.com" }, attribution: { source: "ChatGPT", medium: "ai", landing: "/?utm_source=chatgpt.com", at: iso(300) } });
    const id = crypto.randomUUID();
    await shopOrder(id, { shipping: { name: "Asha Rao", phone: "", email: "asha@example.com ", line1: "", line2: "", city: "Pune", state: "MH", pincode: "411001", notes: "" } });
    expect((await getOrder(id))?.attribution).toMatchObject({ source: "ChatGPT", matched: "email" });
  }, 60_000);

  it("the same photo uploaded in a Google studio chat", async () => {
    const db = await getDb();
    const chat = crypto.randomUUID();
    const bytes = Buffer.from(`photo-${crypto.randomUUID()}`);
    await db.insert(sessions).values({ id: chat, createdAt: ago(600), attribution: { source: "Google", medium: "search", landing: "/custom-bobblehead", at: iso(600) } });
    await db.insert(files).values({ id: crypto.randomUUID(), mediaType: "image/jpeg", size: bytes.length, data: bytes, kind: "upload", sessionId: chat });
    // The team sends the same photo on a payment-link order made in admin.
    const orderFile = crypto.randomUUID();
    await db.insert(files).values({ id: orderFile, mediaType: "image/jpeg", size: bytes.length, data: bytes, kind: "upload", sessionId: null });
    const id = crypto.randomUUID();
    await customOrder(id, nextPhone(), { imageUrl: `/api/files/${orderFile}` });
    await refreshOrderSource(id);
    expect((await getOrder(id))?.attribution).toMatchObject({ source: "Google", medium: "search", matched: "photo" });
  }, 60_000);

  it("the browser that opened the payment link came from ChatGPT itself (order #00024)", async () => {
    const db = await getDb();
    const id = crypto.randomUUID();
    await customOrder(id, nextPhone());
    const phone = crypto.randomUUID();
    await db.insert(analyticsEvents).values([
      event(phone, "/products/custom-keychains", ago(80), { source: "ChatGPT", medium: "ai", landing: "/products/custom-keychains?utm_source=chatgpt.com", city: "Delhi" }),
      event(phone, `/order/${id}/pay`, ago(2)),
    ]);
    await markOrderPaid(id, "cf_24");
    expect((await getOrder(id))?.attribution).toMatchObject({ source: "ChatGPT", landing: "/products/custom-keychains?utm_source=chatgpt.com", matched: "device" });
  }, 60_000);

  it("a Google Ads click by the same WhatsApp number is credited to a payment-link order (order #00023)", async () => {
    const db = await getDb();
    const number = nextPhone();
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerWhatsapp: `+91 ${number}`, createdAt: ago(1500), attribution: { source: "Google Ads", medium: "ad", landing: "/studio?utm_source=google&utm_medium=cpc", at: iso(1500) } });
    const id = crypto.randomUUID();
    await customOrder(id, number);
    await markOrderPaid(id, "cf_23");
    const a = (await getOrder(id))?.attribution;
    expect(a?.ad).toMatchObject({ source: "Google Ads", via: "phone" });
    expect(describeSource(a)).toContain("Google Ads (paid ad) · same WhatsApp");
  }, 60_000);

  it("the same phone connection shortly before fills in an unknown order, but never replaces a known one", async () => {
    const db = await getDb();
    const ip = "2401:4900:1c2a:7b10:1234:5678:9abc:def0";
    await db.insert(analyticsEvents).values(event(crypto.randomUUID(), "/", ago(200), { source: "ChatGPT", medium: "ai", landing: "/?utm_source=chatgpt.com", netKey: netKey("2401:4900:1c2a:7b10::99", IPHONE) }));
    const unknown = crypto.randomUUID();
    await shopOrder(unknown, { customerIp: ip, metaClick: { userAgent: IPHONE } });
    expect((await getOrder(unknown))?.attribution).toMatchObject({ source: "ChatGPT", matched: "network" });
    const google = crypto.randomUUID();
    await shopOrder(google, { customerIp: ip, metaClick: { userAgent: IPHONE }, attribution: { source: "Google", medium: "search", landing: "/", at: iso(3) } });
    expect((await getOrder(google))?.attribution).toMatchObject({ source: "Google" });
    expect((await getOrder(google))?.attribution?.matched).toBeUndefined();
  }, 60_000);

  it("the same full name counts with the same pincode, not a different name", async () => {
    const db = await getDb();
    await db.insert(sessions).values({ id: crypto.randomUUID(), customerName: "Meera  Iyer", createdAt: ago(60 * 24 * 20), shipping: { line1: "", line2: "", city: "Chennai", state: "TN", pincode: "600020", email: "" }, attribution: { source: "Instagram", medium: "social", landing: "/", at: iso(60 * 24 * 20) } });
    const same = crypto.randomUUID();
    await shopOrder(same, { customerName: "Meera Iyer", shipping: { name: "Meera Iyer", phone: "", email: "", line1: "", line2: "", city: "Chennai", state: "TN", pincode: "600020", notes: "" } });
    expect((await getOrder(same))?.attribution).toMatchObject({ source: "Instagram", matched: "name" });
    const other = crypto.randomUUID();
    await shopOrder(other, { customerName: "Meera Krishnan", shipping: { name: "Meera Krishnan", phone: "", email: "", line1: "", line2: "", city: "Chennai", state: "TN", pincode: "600020", notes: "" } });
    expect((await getOrder(other))?.attribution?.source).toBe("Direct");
  }, 60_000);
});

describe("choosing between clues", () => {
  const google = { source: "Google", medium: "search", landing: "/", at: "2026-12-01T10:00:00Z" };
  const chatgpt = { source: "ChatGPT", medium: "ai", landing: "/", at: "2026-11-30T10:00:00Z" };
  it("the earliest strong clue wins and replaces a later different source (first touch)", () => {
    const a = chooseOrderSource(google, [{ a: { ...chatgpt, matched: "email" }, at: Date.parse(chatgpt.at), via: "email", strong: true }], []);
    expect(a).toMatchObject({ source: "ChatGPT", matched: "email" });
  });
  it("a weak clue never replaces a known source, and a strong one beats a weak one", () => {
    expect(chooseOrderSource(google, [{ a: { ...chatgpt, matched: "network" }, at: Date.parse(chatgpt.at), via: "network", strong: false }], [])).toEqual(google);
    const a = chooseOrderSource(null, [
      { a: { ...chatgpt, matched: "name" }, at: Date.parse(chatgpt.at), via: "name", strong: false },
      { a: { ...google, matched: "photo" }, at: Date.parse(google.at), via: "photo", strong: true },
    ], []);
    expect(a).toMatchObject({ source: "Google", matched: "photo" });
  });
  it("names need two real words; files come from the design and every cart photo", () => {
    expect(nameKey("  RAVI   kumar ")).toBe("ravi kumar");
    expect(nameKey("Ravi")).toBeNull();
    expect(nameKey("A B")).toBeNull();
    expect(orderFileIds({ imageUrl: "/api/files/aaaaaaaa-1", items: [{ imageUrl: "/api/files/bbbbbbbb-2", photos: ["/api/files/cccccccc-3", "/api/files/aaaaaaaa-1"] } as never] })).toEqual(["aaaaaaaa-1", "bbbbbbbb-2", "cccccccc-3"]);
  });
  it("the admin label says how it was matched", () => {
    expect(describeSource({ ...chatgpt, matched: "photo" })).toBe("ChatGPT · same photo");
    expect(describeSource({ ...chatgpt, matched: "network" })).toBe("ChatGPT · same connection");
  });
});
