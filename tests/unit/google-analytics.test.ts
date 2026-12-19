import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import type { Attribution } from "@/lib/attribution";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-ga-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const { gaIdsFromCookies, reportPurchaseToGoogle, saveMeasurementSecret, serverReportsPurchase, googleLearningStatus } = await import("@/lib/google-analytics");
const { saveSettings } = await import("@/lib/data/site");
const { getDb } = await import("@/lib/db/client");
const { orders, sessions } = await import("@/lib/db/schema");
const { getOrder } = await import("@/lib/data/orders");

afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const cookieJar = (c: Record<string, string>) => (n: string) => c[n];

describe("Google Analytics visitor from Google's cookies", () => {
  it("reads the client id and the session id (old and new cookie formats)", () => {
    expect(gaIdsFromCookies(cookieJar({ _ga: "GA1.1.1234567890.1730800000", _ga_ABC123: "GS1.1.1730811111.3.1.1730811200.0.0.0" }), "G-ABC123")).toEqual({
      cid: "1234567890.1730800000",
      sid: "1730811111",
    });
    expect(gaIdsFromCookies(cookieJar({ _ga: "GA1.1.987654321.1730800000", _ga_ABC123: "GS2.1.s1730822222$o4$g1$t1730822300$j60$l0$h0" }), "G-ABC123")).toEqual({
      cid: "987654321.1730800000",
      sid: "1730822222",
    });
    expect(gaIdsFromCookies(cookieJar({ _ga: "GA1.1.987654321.1730800000" }), "G-ABC123")).toEqual({ cid: "987654321.1730800000" });
    expect(gaIdsFromCookies(cookieJar({ _ga: "junk" }), "G-ABC123")).toBeNull();
    expect(gaIdsFromCookies(cookieJar({}), "G-ABC123")).toBeNull();
  });
});

describe("a Google Ads sale paid in another browser reaches Google from the server", () => {
  const AD_AT = new Date(Date.now() - 3_600_000).toISOString();
  const googlePhoneAd = { source: "Google", medium: "search", landing: "/", at: new Date().toISOString(), ad: { source: "Google Ads", landing: "/studio", at: AD_AT, term: "3d figurine", via: "phone" as const } };

  async function order(id: string, whatsapp: string, attribution: Attribution) {
    const db = await getDb();
    await db.insert(orders).values({
      id, source: "shop", imageUrl: "/brand/mark.svg", productId: "solo-figurine", productName: "Solo figurine", sizeId: "15cm",
      sizeLabel: "Standard · 15 cm", priceInr: 4499, whatsapp, status: "paid", attribution,
    });
    return (await getOrder(id))!;
  }

  it("does nothing until Google Analytics and the secret are set", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const o = await order(crypto.randomUUID(), "9449667051", googlePhoneAd);
    expect(await reportPurchaseToGoogle(o)).toBe("skipped");
    expect(await serverReportsPurchase(o)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  }, 60_000);

  it("sends the purchase as the GA visitor who gave the number in the studio, once configured", async () => {
    await saveSettings({ ga4Id: "G-TEST1234" });
    await saveMeasurementSecret("abc_DEF-123456");
    const db = await getDb();
    await db.insert(sessions).values({
      id: crypto.randomUUID(),
      customerWhatsapp: "+91 94496 67051",
      attribution: { source: "Google Ads", medium: "ad", landing: "/studio", at: AD_AT, ga: { cid: "1234567890.1730800000", sid: "1730811111" } },
    });
    const calls: { url: string; body: { client_id: string; events: { name: string; params: Record<string, unknown> }[] } }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: { body: string }) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return new Response(null, { status: 204 });
      }),
    );
    const o = await order(crypto.randomUUID(), "919449667051", googlePhoneAd);
    expect(await serverReportsPurchase(o)).toBe(true); // so the order page skips its own GA4 purchase
    expect(await reportPurchaseToGoogle(o)).toBe("sent");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://www.google-analytics.com/mp/collect?measurement_id=G-TEST1234&api_secret=abc_DEF-123456");
    expect(calls[0].body.client_id).toBe("1234567890.1730800000");
    expect(calls[0].body.events[0]).toMatchObject({
      name: "purchase",
      params: { transaction_id: o.id, currency: "INR", value: 4499, session_id: "1730811111" },
    });
    const status = await googleLearningStatus();
    expect(status).toMatchObject({ measurementId: "G-TEST1234", hasSecret: true, last: { ok: true, orderNumber: o.orderNumber } });
    expect(JSON.stringify(status)).not.toContain("abc_DEF-123456");
  }, 60_000);

  it("leaves other sales to the browser: same-browser ad sales, Meta sales, and numbers never seen in the studio", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const sameBrowser = await order(crypto.randomUUID(), "9449667051", { ...googlePhoneAd, ad: { ...googlePhoneAd.ad, via: undefined } });
    const meta = await order(crypto.randomUUID(), "9449667051", { ...googlePhoneAd, ad: { ...googlePhoneAd.ad, source: "Facebook" } });
    const stranger = await order(crypto.randomUUID(), "9000000001", googlePhoneAd);
    for (const o of [sameBrowser, meta, stranger]) {
      expect(await serverReportsPurchase(o)).toBe(false);
      expect(await reportPurchaseToGoogle(o)).toBe("skipped");
    }
    expect(send).not.toHaveBeenCalled();
  }, 60_000);

  it("a refused secret shows up in Admin → Ads", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("bad", { status: 403 })));
    const o = await order(crypto.randomUUID(), "9449667051", googlePhoneAd);
    expect(await reportPurchaseToGoogle(o)).toBe("failed");
    expect((await googleLearningStatus()).last).toMatchObject({ ok: false, error: "Google answered HTTP 403" });
  }, 60_000);
});
