import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isBotUserAgent } from "@/lib/analytics-ua";
import type { Attribution } from "@/lib/attribution";

const dir = mkdtempSync(path.join(tmpdir(), "y3d-preview-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const visit = { ua: "", ip: "", staff: false, attribution: null as Attribution | null };
vi.mock("@/lib/alerts", () => ({ notifyOwner: vi.fn(async () => {}) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": visit.ua, "x-real-ip": visit.ip }),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));
vi.mock("@/lib/admin-auth", () => ({ isStaffDevice: async () => visit.staff, isAdmin: async () => false }));
vi.mock("@/lib/owner", () => ({ getResolvedAttribution: async () => visit.attribution }));

const { claimCustomOrderVisitor } = await import("@/lib/custom-order");
const { createOrder, getOrder, updateOrder } = await import("@/lib/data/orders");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const PREVIEW = "WhatsApp/2.23.20.0";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1";
const SHOP_IP = "203.0.113.5";
const CUSTOMER_IP = "198.51.100.77";
const google: Attribution = { source: "Google", medium: "search", landing: "/", at: "2026-12-10T10:00:00.000Z", city: "Thane" };
const open = async (id: string, v: Partial<typeof visit>) => {
  Object.assign(visit, { staff: false, attribution: null }, v);
  await claimCustomOrderVisitor((await getOrder(id))!);
  return (await getOrder(id))!;
};

describe("payment link: whose visit is saved (owner, 17 Dec 2026: every order showed the same IP)", () => {
  let id = "";
  beforeEach(async () => {
    id = crypto.randomUUID();
    await createOrder({
      id, source: "custom", sessionId: null, imageUrl: "/brand/mark.svg", productId: "custom", productName: "Custom piece", sizeId: "custom", sizeLabel: "Custom",
      priceInr: 5499, whatsapp: "9000012345", status: "awaiting_payment",
    });
  }, 60_000); // the first one starts the embedded database

  it("knows WhatsApp's link preview from WhatsApp's own browser", () => {
    expect(isBotUserAgent(PREVIEW)).toBe(true);
    expect(isBotUserAgent("WhatsApp/2.26.49.78 iOS/26.6 Device/iPhone")).toBe(true);
    expect(isBotUserAgent(`${PHONE} WhatsApp/2.26.49.78`)).toBe(false);
  });

  it("the sender's link preview and the shop's own phone save nothing; the customer's visit does", async () => {
    const own = { source: "ChatGPT", medium: "ai", landing: "/", at: "2026-11-11T16:13:58.220Z", city: "Anekal" } satisfies Attribution;
    for (const v of [{ ua: PREVIEW }, { ua: PHONE, staff: true }]) {
      const o = await open(id, { ...v, ip: SHOP_IP, attribution: own });
      expect([o.customerIp, o.attribution, o.metaClick]).toEqual([null, null, null]);
    }
    const o = await open(id, { ua: PHONE, ip: CUSTOMER_IP, attribution: google });
    expect(o.customerIp).toBe(CUSTOMER_IP);
    expect(o.attribution?.source).toBe("Google");
    expect(o.metaClick?.userAgent).toBe(PHONE);
    // Only the first real visit counts.
    expect((await open(id, { ua: PHONE, ip: "192.0.2.9", attribution: null })).customerIp).toBe(CUSTOMER_IP);
  });

  it("a source already found from the number stays, and the customer's IP is still saved", async () => {
    await updateOrder(id, { attribution: { source: "ChatGPT", medium: "ai", landing: "/", at: "2026-12-01T10:00:00.000Z", matched: "phone" } });
    const o = await open(id, { ua: PHONE, ip: CUSTOMER_IP, attribution: google });
    expect(o.attribution).toMatchObject({ source: "ChatGPT", matched: "phone", city: "Thane" });
    expect(o.customerIp).toBe(CUSTOMER_IP);
  });
});
