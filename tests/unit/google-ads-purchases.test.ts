import { describe, expect, it } from "vitest";
import { istConversionTime, PURCHASE_CONVERSION_NAME, purchaseUploads } from "@/lib/google-ads-purchases";

const now = Date.parse("2026-11-28T12:00:00Z");
const gclid = "Cj0KCQiA_test-click-id-1234567890";
const base = { items: null, refundedInr: null, status: "delivered", priceInr: 6999 };

describe("paid orders sent to Google Ads as purchases (owner, 28 Nov 2026)", () => {
  it("matches the conversion action created in Google Ads", () => {
    expect(PURCHASE_CONVERSION_NAME).toBe("Website purchase (orders)");
  });

  it("India time with the offset Google needs", () => {
    expect(istConversionTime(new Date("2026-11-13T18:18:13Z"))).toBe("2026-11-13 23:48:13+0530");
  });

  it("sends paid orders with a Google click id (own or remembered ad click), net of refunds; skips the rest", () => {
    const rows = purchaseUploads(
      [
        { ...base, orderNumber: 23, paidAt: new Date("2026-11-13T18:18:13Z"), attribution: { source: "Direct", ad: { source: "Google Ads", clickId: { type: "gclid", value: gclid } } } },
        { ...base, orderNumber: 30, paidAt: new Date("2026-11-20T10:00:00Z"), refundedInr: 5000, status: "paid", attribution: { source: "Google Ads", medium: "ad", clickId: { type: "gclid", value: gclid } } },
        { ...base, orderNumber: 17, paidAt: new Date("2026-11-05T10:00:00Z"), attribution: { source: "Google", ad: { source: "Google Ads" } } }, // no click id
        { ...base, orderNumber: 22, paidAt: new Date("2026-11-11T10:00:00Z"), status: "cancelled", attribution: { clickId: { type: "gclid", value: gclid } } },
        { ...base, orderNumber: 26, paidAt: new Date("2026-11-15T10:00:00Z"), status: "refunded", attribution: { clickId: { type: "gclid", value: gclid } } },
        { ...base, orderNumber: 31, paidAt: null, attribution: { clickId: { type: "gclid", value: gclid } } }, // unpaid
        { ...base, orderNumber: 5, paidAt: new Date("2026-08-01T10:00:00Z"), attribution: { clickId: { type: "gclid", value: gclid } } }, // too old
        { ...base, orderNumber: 32, paidAt: new Date("2026-11-21T10:00:00Z"), attribution: { clickId: { type: "gbraid", value: gclid } } }, // not a gclid
      ],
      now,
    );
    expect(rows).toEqual([
      { gclid, time: "2026-11-13 23:48:13+0530", value: 6999, orderId: "00023" },
      { gclid, time: "2026-11-20 15:30:00+0530", value: 1999, orderId: "00030" },
    ]);
  });
});
