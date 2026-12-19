import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { isAdminPath, shouldReportPurchase } from "@/lib/analytics-scope";
import { GIFT_GUIDES } from "@/lib/gifts";
import { INDEXNOW_KEY_FILE, indexNowPayload, indexNowUrls } from "@/lib/indexnow";
import { productPriceTitle, quoteTitle } from "@/lib/landing-meta";
import { META_DESCRIPTION_MAX, productMetaDescription, variantDescription } from "@/lib/meta-text";
import { DEFAULT_SETTINGS, isDevotional, type Product } from "@/lib/site-types";
import { productLd } from "@/lib/structured-data";

/** Small fixes of the Dec 2026 plan (B8). */
afterEach(() => {
  delete process.env.SITE_THEME;
});

const product = (p: Partial<Product> & Pick<Product, "id" | "name" | "sizes">): Product => ({
  tagline: "",
  description: "",
  imageUrl: "/api/files/11111111-1111-4111-8111-111111111111",
  images: [],
  aiNotes: "",
  active: true,
  sortOrder: 0,
  ...p,
});
const customModel = product({ id: "custom-model", name: "Custom 3D model", sizes: [{ id: "small", label: "Small", priceInr: null }] });
const religious = product({
  id: "religious-models",
  name: "Religious Models",
  sizes: [
    { id: "13cm", label: "Small · 13 cm", priceInr: 3499 },
    { id: "15cm", label: "Standard · 15 cm", priceInr: 4499 },
  ],
});
const solo = product({ id: "solo-figurine", name: "Solo figurine", sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 3499 }] });
const noReviews = { reviews: [], rating: { average: 0, count: 0 }, refundPolicyPublished: true };

describe("the purchase event is not fired for the owner or an admin", () => {
  const customer = { pathname: "/order/5b0f6a0e-3c44-4e7e-9d1b-2f1f5a8f0c11", staff: false, internalDevice: false, alreadyReported: false };

  it("fires once for a customer on their order page", () => {
    expect(shouldReportPurchase(customer)).toBe(true);
    expect(shouldReportPurchase({ ...customer, alreadyReported: true })).toBe(false);
  });

  it("does not fire when an admin is signed in on this browser and opens a customer's order", () => {
    expect(shouldReportPurchase({ ...customer, staff: true })).toBe(false);
  });

  it("does not fire on a device that has opened /admin before (the owner's phone or laptop), signed in or not", () => {
    expect(shouldReportPurchase({ ...customer, internalDevice: true })).toBe(false);
  });

  it("does not fire on any /admin page", () => {
    for (const pathname of ["/admin", "/admin/orders", "/admin/card/123", "/admin/bill/123"]) {
      expect(isAdminPath(pathname)).toBe(true);
      expect(shouldReportPurchase({ ...customer, pathname }), pathname).toBe(false);
    }
  });
});

describe("/products/custom-model is a quote page", () => {
  it("has a quote title, not 'from Your Photo'", () => {
    const title = productPriceTitle(customModel, [customModel, solo])!;
    expect(title).toBe(quoteTitle(customModel));
    expect(title).toMatch(/Get a Quote/);
    expect(title).not.toMatch(/from Your Photo/i);
    expect(title.length).toBeLessThanOrEqual(60);
  });

  it("has no Product markup, because there is no Offer to state", () => {
    expect(productLd(customModel, DEFAULT_SETTINGS, noReviews)).toBeNull();
  });

  it("priced products keep their markup, each with an Offer", () => {
    const one = productLd(solo, DEFAULT_SETTINGS, noReviews) as { offers?: { price: number } };
    expect(one.offers?.price).toBe(3499);
    const group = productLd(religious, DEFAULT_SETTINGS, noReviews) as { hasVariant: { offers: { price: number } }[] };
    expect(group.hasVariant.map((v) => v.offers.price)).toEqual([3499, 4499]);
  });

  it("leaves Sparky3D Craft Co's markup as it was", () => {
    process.env.SITE_THEME = "sparky";
    expect(productLd(customModel, DEFAULT_SETTINGS, noReviews)).not.toBeNull();
  });
});

describe("/products/religious-models has its own description", () => {
  it("doesn't say 'from your photo', states the catalog price and no height", () => {
    const d = productMetaDescription(religious, "Bengaluru");
    expect(isDevotional(religious)).toBe(true);
    expect(d).toContain("custom 3D printed idols and devotional statues, from ₹3,499.");
    expect(d).not.toMatch(/from your photo/i);
    expect(d).not.toMatch(/\d\s?(cm|inch)/i);
    expect(d.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    expect(variantDescription(religious, "Small · 13 cm", "Bengaluru")).not.toMatch(/from your photo/i);
  });

  it("other figurines keep 'from your photo'", () => {
    expect(isDevotional(solo)).toBe(false);
    expect(productMetaDescription(solo, "Bengaluru")).toContain("from your photo, from ₹3,499.");
  });
});

describe("titles on the guides touched in this build", () => {
  it("are under 90 characters with the brand added", () => {
    const withBrand = (t: string) => `${t} · Yours 3D India`;
    for (const slug of ["birthday", "retirement-farewell", "engagement", "wedding", "anniversary", "for-couples", "christmas", "new-year", "pet-miniature"]) {
      const g = GIFT_GUIDES.find((x) => x.slug === slug)!;
      expect(withBrand(g.metaTitle).length, slug).toBeLessThan(90);
    }
  });
});

describe("IndexNow helper", () => {
  it("has its key file in public/, named after the key it contains", () => {
    const keyFile = readdirSync("public").find((f) => INDEXNOW_KEY_FILE.test(f))!;
    expect(keyFile).toBeTruthy();
    expect(`${readFileSync(`public/${keyFile}`, "utf8").trim()}.txt`).toBe(keyFile);
  });

  it("builds the request for a list of changed paths or URLs", () => {
    const key = "0123456789abcdef0123456789abcdef";
    expect(indexNowPayload("https://example.test/", key, ["/cake-topper", "https://example.test/reviews", " ", "# note", "/cake-topper"])).toEqual({
      host: "example.test",
      key,
      keyLocation: `https://example.test/${key}.txt`,
      urlList: ["https://example.test/cake-topper", "https://example.test/reviews"],
    });
  });

  it("refuses another site's URL and a malformed key", () => {
    expect(() => indexNowUrls("https://example.test", ["https://other.test/page"])).toThrow(/not on/);
    expect(() => indexNowPayload("https://example.test", "short", ["/"])).toThrow(/32 hex/);
  });

  it("the list for this deploy holds only paths of this site", () => {
    const lines = readFileSync("scripts/indexnow-urls.txt", "utf8").split(/\r?\n/);
    const urls = indexNowUrls("https://example.test", lines);
    // Bulk and return-gift build (3 Dec 2026): the list was replaced with that build's pages.
    expect(urls).toContain("https://example.test/3d-printed-return-gifts");
    expect(urls).toContain("https://example.test/corporate-gifts");
    expect(urls.every((u) => u.startsWith("https://example.test/"))).toBe(true);
    // The titles on hold until about 25 Dec were not changed, so they are not resubmitted.
    expect(urls.some((u) => /3d-miniature-bangalore|3d-miniature-price-in-india/.test(u))).toBe(false);
  });
});
