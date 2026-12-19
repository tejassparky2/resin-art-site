import { describe, expect, it } from "vitest";
import { catalogTotal, customLinkSchema, MAX_LINK_INR, parseRupees } from "@/lib/custom-order";

describe("payment links: amounts", () => {
  it("reads rupee amounts the owner types", () => {
    expect(parseRupees("4999")).toBe(4999);
    expect(parseRupees("₹4,999")).toBe(4999);
    expect(parseRupees(" 12,500.00 ")).toBe(12500);
    expect(parseRupees("0")).toBeNull();
    expect(parseRupees("-5")).toBeNull();
    expect(parseRupees("49.5")).toBeNull();
    expect(parseRupees("abc")).toBeNull();
    expect(parseRupees(String(MAX_LINK_INR + 1))).toBeNull();
  });

  it("prices catalog items, with the bulk price from the bulk minimum", () => {
    const keychain = { priceInr: 999, bulkMinQty: 10, bulkPriceInr: 499 };
    expect(catalogTotal(keychain, 1)).toBe(999);
    expect(catalogTotal(keychain, 9)).toBe(8991);
    expect(catalogTotal(keychain, 10)).toBe(4990);
    expect(catalogTotal({ priceInr: null }, 2)).toBeNull();
  });
});

describe("payment links: form checks", () => {
  const base = { customerName: "Priya", whatsapp: "9876543210" };

  it("needs a product or a description", () => {
    expect(customLinkSchema.safeParse(base).success).toBe(false);
    expect(customLinkSchema.safeParse({ ...base, description: "Couple figurine with dog" }).success).toBe(true);
    expect(customLinkSchema.safeParse({ ...base, productId: "couple-figurine" }).success).toBe(true);
  });

  it("needs a customer name and a sensible quantity", () => {
    expect(customLinkSchema.safeParse({ ...base, customerName: "P", description: "Custom piece" }).success).toBe(false);
    expect(customLinkSchema.safeParse({ ...base, description: "Custom piece", qty: "0" }).success).toBe(false);
    expect(customLinkSchema.safeParse({ ...base, description: "Custom piece", qty: "12" }).data?.qty).toBe(12);
  });
});
