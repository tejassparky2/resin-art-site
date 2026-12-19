import { describe, expect, it } from "vitest";
import { bulkNote, hasBulk, unitPrice } from "@/lib/site-types";

const keychain = { priceInr: 999, bulkMinQty: 10, bulkPriceInr: 499 };

describe("bulk prices", () => {
  it("charges the single price below the bulk quantity and the bulk price from it", () => {
    expect(unitPrice(keychain, 1)).toBe(999);
    expect(unitPrice(keychain, 9)).toBe(999);
    expect(unitPrice(keychain, 10)).toBe(499);
    expect(unitPrice(keychain, 25)).toBe(499);
    expect(bulkNote(keychain)).toBe("₹499 each for 10 or more");
  });

  it("ignores a missing, incomplete or not-cheaper bulk price", () => {
    expect(unitPrice({ priceInr: 3499 }, 20)).toBe(3499);
    expect(hasBulk({ priceInr: 999, bulkMinQty: 10, bulkPriceInr: null })).toBe(false);
    expect(hasBulk({ priceInr: 999, bulkMinQty: 1, bulkPriceInr: 499 })).toBe(false);
    expect(unitPrice({ priceInr: 999, bulkMinQty: 10, bulkPriceInr: 1200 }, 10)).toBe(999);
    expect(unitPrice({ priceInr: null, bulkMinQty: 10, bulkPriceInr: 499 }, 10)).toBeNull();
    expect(bulkNote({ priceInr: 3499 })).toBeNull();
  });
});
