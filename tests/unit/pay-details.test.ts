import { describe, expect, it } from "vitest";
import { canSavePayDetails, cleanBaseText, needsPayDetails, parsePayDetails } from "@/lib/pay-details";

const shipping = { name: "Asha Rao", phone: "98765 43210", email: "", line1: "12 MG Road", line2: "", city: "Pune", state: "Maharashtra", pincode: "411001", notes: "" };
const saved = { ...shipping, phone: "9876543210" };
const order = { source: "custom", shipping: null, paidAt: null, status: "awaiting_payment" };

describe("text on the base", () => {
  it("is one line of at most 40 characters, or nothing", () => {
    expect(cleanBaseText("  Happy\n Birthday  Dad ")).toBe("Happy Birthday Dad");
    expect(cleanBaseText("x".repeat(60))).toHaveLength(40);
    expect(cleanBaseText("   ")).toBeNull();
    expect(cleanBaseText(5)).toBeNull();
  });
});

describe("payment link: delivery details before payment", () => {
  it("asks only payment-link orders that have no address", () => {
    expect(needsPayDetails(order)).toBe(true);
    expect(needsPayDetails({ ...order, shipping: saved })).toBe(false);
    expect(needsPayDetails({ ...order, source: "shop" })).toBe(false);
    expect(needsPayDetails({ ...order, source: "studio" })).toBe(false);
  });

  it("an address can be corrected until payment, then only filled in if missing", () => {
    expect(canSavePayDetails({ ...order, shipping: saved })).toBe(true);
    expect(canSavePayDetails({ ...order, shipping: saved, paidAt: new Date() })).toBe(false);
    expect(canSavePayDetails({ ...order, paidAt: new Date(), status: "paid" })).toBe(true);
    expect(canSavePayDetails({ ...order, status: "cancelled" })).toBe(false);
    expect(canSavePayDetails({ ...order, source: "shop" })).toBe(false);
  });

  it("checks the details by the checkout's rules", () => {
    const ok = parsePayDetails({ shipping, consent: true, needBy: "2026-12-30" }, "2026-12-17");
    expect(ok).toEqual({ ok: true, shipping: { ...saved, marketing: false, needBy: "2026-12-30" } });
    const past = parsePayDetails({ shipping, consent: true, needBy: "2026-12-01" }, "2026-12-17");
    expect(past.ok && past.shipping.needBy).toBeUndefined();
    const error = (raw: unknown) => {
      const r = parsePayDetails(raw);
      return r.ok ? null : r.error;
    };
    expect(error({ shipping: { ...shipping, pincode: "123" }, consent: true })).toContain("PIN code");
    expect(error({ shipping: { ...shipping, line1: "" }, consent: true })).toContain("full address");
    expect(error({ shipping: { ...shipping, phone: "123" }, consent: true })).toContain("WhatsApp number");
    expect(error({ shipping, consent: false })).toContain("WhatsApp updates");
    expect(error(null)).toBeTruthy();
  });
});
