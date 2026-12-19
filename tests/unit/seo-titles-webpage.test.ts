import { afterEach, describe, expect, it } from "vitest";
import { GIFT_GUIDES } from "@/lib/gifts";
import { bobbleheadTitle, CAKE_TOPPER_TITLE, keychainTitle, petTitle, quoteTitle } from "@/lib/landing-meta";
import { PAGE_UPDATED, pageUpdatedAt } from "@/lib/page-dates";
import { fitDescription, withShareCard } from "@/lib/seo";
import { guidePageLd, hasProductMarkup } from "@/lib/structured-data";

/** Owner, 2 Dec 2026 ("do A B C F"): short titles, whole-sentence descriptions, WebPage markup on guides. */

afterEach(() => {
  delete process.env.SITE_THEME;
});

// The live brand suffix is " · Yours 3D India" (17 characters): a page's own title of 43 keeps the whole tag at 60.
const OWN_MAX = 43;
const sizes = (a: number | null) => [{ id: "13cm", label: "Small · 13 cm", priceInr: a }];
const item = (id: string, price: number | null, imageUrl: string | null = "/p.jpg") => ({ id, name: id, sizes: sizes(price), imageUrl, images: [] as string[] });

describe("B: titles fit in Google's 60 characters with the brand", () => {
  it("gift guides", () => {
    for (const g of GIFT_GUIDES) expect(g.metaTitle.length, g.slug).toBeLessThanOrEqual(OWN_MAX);
  });
  it("landing and product titles that carry a price", () => {
    const catalog = [item("solo-figurine", 3499), item("custom-keychains", 999)];
    for (const t of [CAKE_TOPPER_TITLE, bobbleheadTitle(catalog), keychainTitle(catalog), petTitle(item("pet-figurine", 2499)), quoteTitle({ name: "Custom 3D model" })]) {
      expect(t.length, t).toBeLessThanOrEqual(OWN_MAX);
    }
  });
});

describe("fitDescription", () => {
  it("keeps whole sentences within 155 characters", () => {
    const long = "First sentence about the gift is here. Second sentence adds a little more detail for the reader. Third sentence would push it well past the limit for Google.";
    const out = fitDescription(long);
    expect(out.length).toBeLessThanOrEqual(155);
    expect(out).toBe("First sentence about the gift is here. Second sentence adds a little more detail for the reader.");
    expect(fitDescription("Short one.")).toBe("Short one.");
  });
  it("every gift guide description fits once trimmed", () => {
    for (const g of GIFT_GUIDES) expect(fitDescription(g.metaDescription).length, g.slug).toBeLessThanOrEqual(155);
  });
});

describe("withShareCard", () => {
  it("leaves Sparky3D Craft Co's metadata untouched", async () => {
    process.env.SITE_THEME = "sparky";
    const meta = { title: "Anything", description: "A".repeat(300) };
    expect(await withShareCard(meta, "/about")).toBe(meta);
  });
});

describe("F: guidePageLd", () => {
  it("points only at products that carry Product markup", () => {
    const products = [item("solo-figurine", 3499), item("family-figurine", 7499, null), item("custom-model", null)];
    expect(hasProductMarkup(products[0])).toBe(true);
    expect(hasProductMarkup(products[1])).toBe(false);
    expect(hasProductMarkup(products[2])).toBe(false);
    const ld = guidePageLd({ name: "Guide", description: "About it.", path: "/gifts/family", products, about: ["family-figurine", "solo-figurine", "solo-figurine", "gone"], dateModified: pageUpdatedAt("/gifts/family") })!;
    expect(ld["@type"]).toBe("WebPage");
    expect(ld["@id"]).toMatch(/\/gifts\/family#webpage$/);
    expect(ld.isPartOf["@id"]).toMatch(/\/#website$/);
    expect(ld.publisher["@id"]).toMatch(/\/#organization$/);
    expect(ld.inLanguage).toBe("en-IN");
    expect(ld.about).toEqual([{ "@id": expect.stringMatching(/\/products\/solo-figurine#product$/) }]);
    expect(ld.dateModified).toBe(PAGE_UPDATED["/gifts/family"]);
  });
  it("defaults to every product with markup and leaves out what it doesn't know", () => {
    const ld = guidePageLd({ name: "Guide", description: "About it.", path: "/corporate-gifts", products: [item("a", 1), item("b", 2)] })!;
    expect(ld.about).toHaveLength(2);
    expect(ld).not.toHaveProperty("dateModified");
    expect(guidePageLd({ name: "G", description: "D.", path: "/x", products: [] })).not.toHaveProperty("about");
  });
  it("is Yours3D only", () => {
    process.env.SITE_THEME = "sparky";
    expect(guidePageLd({ name: "G", description: "D.", path: "/x", products: [] })).toBeNull();
  });
  it("every gift guide has a real last-edit date", () => {
    for (const g of GIFT_GUIDES) expect(PAGE_UPDATED[`/gifts/${g.slug}`], g.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
