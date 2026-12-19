import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import robots from "@/app/robots";
import { proxy } from "@/proxy";
import { isAdminPath, thirdPartyTags } from "@/lib/analytics-scope";
import { clampWords, fitSentences, galleryAlt, homeDescription, priceClause, productMetaDescription, variantDescription } from "@/lib/meta-text";
import { consentedGallery, latestDate, sitemapImages } from "@/lib/sitemap-images";
import { DEFAULT_SETTINGS, entryPrices, figurineFrom, figurineRange, isPetOnly, lowestFigurinePrice, nextInCatalog, type Product } from "@/lib/site-types";
import { collectionPageLd, organizationLd, productLd, YOURS3D_LISTINGS } from "@/lib/structured-data";

/** SEO audit of 1 Dec 2026: snippets, prices, schema, robots, sitemap images, HSTS, admin analytics. */

afterEach(() => {
  delete process.env.SITE_THEME;
});

const sizes = (a: number, b: number, c: number) => [
  { id: "13cm", label: "Small · 13 cm", priceInr: a },
  { id: "15cm", label: "Standard · 15 cm", priceInr: b },
  { id: "18cm", label: "Large · 18 cm", priceInr: c },
];
const product = (p: Partial<Product> & Pick<Product, "id" | "name" | "sizes">): Product => ({
  tagline: "",
  description: "",
  imageUrl: null,
  images: [],
  aiNotes: "",
  active: true,
  sortOrder: 0,
  ...p,
});

// The live catalog on 1 Dec 2026 (prices from yours3dindia.com/products).
const LIVE = [
  product({ id: "solo-figurine", name: "Solo figurine", tagline: "One person, full of personality", sizes: sizes(3499, 4499, 5499), imageUrl: "/api/files/407a7afe-9c0b-4870-8f6c-1c707a440f1b" }),
  product({ id: "couple-figurine", name: "Couple figurine", sizes: sizes(5999, 6999, 7999) }),
  product({ id: "family-figurine", name: "Family figurine", sizes: sizes(7499, 8499, 9499) }),
  product({ id: "pet-figurine", name: "Pet figurine", tagline: "Your dog, cat or beloved pet, 3D printed from a photo", sizes: sizes(2499, 3499, 4499) }),
  product({ id: "custom-model", name: "Custom 3D model", sizes: [{ id: "small", label: "Small", priceInr: null }] }),
  product({ id: "religious-models", name: "Religious Models", sizes: sizes(3499, 4499, 5499) }),
  product({ id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "std", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 599 }] }),
];
// The sample catalog (e2e, fresh installs): "pet-figurine" there is a person + pet piece, dearer than solo.
const SAMPLE = [
  product({ id: "solo-figurine", name: "Solo figurine", sizes: sizes(3999, 4999, 5999) }),
  product({ id: "pet-figurine", name: "Person + pet", sizes: sizes(5499, 6499, 7499) }),
];

describe("snippet text never cuts a word", () => {
  it("clampWords stops at a word and marks the cut", () => {
    const long = "Custom 3D printed miniature statue made in Bengaluru with free delivery across India ".repeat(4);
    const out = clampWords(long, 60);
    expect(out.length).toBeLessThanOrEqual(60);
    expect(out.endsWith("…")).toBe(true);
    expect(long.startsWith(out.slice(0, -1))).toBe(true);
    expect(long.charAt(out.length - 1)).toBe(" ");
    expect(clampWords("Short and sweet.", 60)).toBe("Short and sweet.");
  });

  it("fitSentences keeps whole sentences and skips one that doesn't fit", () => {
    expect(fitSentences(["One two.", "x".repeat(200), "Three."], 30)).toBe("One two. Three.");
    expect(fitSentences([null, "", "Only."])).toBe("Only.");
  });

  it("every product description is whole sentences, 155 characters at most, prices from the catalog", () => {
    for (const p of LIVE) {
      const d = productMetaDescription(p, "Bangalore");
      expect(d.length, d).toBeLessThanOrEqual(155);
      expect(d, d).toMatch(/[.…]$/);
      expect(d).not.toMatch(/Beng$|Ma$/);
      // The tagline is no longer run into the boilerplate ("…personality Custom 3D…").
      if (p.tagline) expect(d).not.toContain(p.tagline);
    }
    expect(productMetaDescription(LIVE[0], "Bangalore")).toBe(
      "Solo figurine: a custom 3D printed miniature statue from your photo, from ₹3,499. Free delivery across India. Free design preview before we print.",
    );
    expect(productMetaDescription(LIVE[3], "Bangalore")).toContain("from ₹2,499");
    expect(productMetaDescription(LIVE[6], "Bangalore")).toContain("₹999 each, or ₹599 each for 10+");
    expect(productMetaDescription(LIVE[4], "Bangalore")).toContain("priced on request");
  });
});

describe("entry prices: people and pets start at different prices", () => {
  it("names both when a pet-only figurine is cheaper than the solo figurine", () => {
    expect(isPetOnly(LIVE[3])).toBe(true);
    expect(isPetOnly(SAMPLE[1])).toBe(false);
    expect(entryPrices(LIVE)).toEqual({ person: 3499, pet: 2499 });
    expect(priceClause(LIVE)).toBe("people from ₹3,499, pets from ₹2,499");
    expect(lowestFigurinePrice(LIVE)).toBe(2499);
    expect(figurineRange(LIVE)).toEqual({ min: 2499, max: 9499 });
    // Keychains are not a figure price.
    expect(figurineFrom(LIVE)).toBe(3499);
  });

  it("keeps a single 'from' price when no cheaper pet piece exists", () => {
    expect(entryPrices(SAMPLE)).toEqual({ person: 3999, pet: null });
    expect(priceClause(SAMPLE)).toBe("from ₹3,999");
    expect(priceClause([])).toBe("");
  });

  it("home description: short, both prices, the shop's city", () => {
    const d = homeDescription(LIVE, "Bangalore");
    expect(d).toBe("Custom 3D miniature statues from your photo: people from ₹3,499, pets from ₹2,499. Free design preview and free delivery across India. Made in Bengaluru.");
    expect(d.length).toBeLessThanOrEqual(155);
    expect(homeDescription(SAMPLE, "Pune")).toBe("Custom 3D miniature statues from your photo, from ₹3,999. Free design preview and free delivery across India. Made in Pune.");
  });
});

describe("product structured data (Yours3D)", () => {
  const opts = { reviews: [], rating: { average: 0, count: 0 }, refundPolicyPublished: true };
  const settings = { ...DEFAULT_SETTINGS, city: "Bangalore", productionDaysMin: 4, productionDaysMax: 6, deliveryDaysMin: 2, deliveryDaysMax: 3 };

  it("each size has its own description and material PLA+ (owner: 'I print in pla + not pla')", () => {
    const ld = productLd(LIVE[0], settings, opts) as unknown as { material: string; image: string[]; hasVariant: { description: string; material: string; image: string[] }[] };
    expect(ld.material).toBe("PLA+");
    expect(ld.hasVariant).toHaveLength(3);
    for (const v of ld.hasVariant) {
      expect(v.material).toBe("PLA+");
      expect(v.description).toContain("multi-colour PLA+ (no paint)");
      expect(v.description).toContain("black name base");
      expect(v.image[0]).toMatch(/\/api\/files\//);
    }
    expect(variantDescription(LIVE[6], "Small", "Bangalore")).toContain("2.5D keychain");
  });

  it("real reviews still give the rating markup (unchanged)", () => {
    const reviews = [{ id: "r1", name: "Priya", body: "Looks exactly like my dad", rating: 5, createdAt: new Date("2026-11-20T00:00:00Z") }];
    const ld = productLd(LIVE[0], settings, { ...opts, reviews: reviews as never, rating: { average: 5, count: 1 } }) as unknown as Record<string, unknown>;
    expect(ld.aggregateRating).toMatchObject({ ratingValue: 5, reviewCount: 1 });
    expect((ld.review as { author: { name: string } }[])[0].author.name).toBe("Priya");
  });

  it("no Product markup without a real photo (family and pet until the owner uploads one)", () => {
    expect(productLd(LIVE[3], settings, opts)).toBeNull();
    expect(productLd(LIVE[2], settings, opts)).toBeNull();
  });

  it("Sparky3D Craft Co's markup is unchanged", () => {
    process.env.SITE_THEME = "sparky";
    const ld = productLd(LIVE[3], settings, opts) as unknown as Record<string, unknown> & { hasVariant: Record<string, unknown>[] };
    expect(ld["@type"]).toBe("ProductGroup");
    expect(ld.material).toBeUndefined();
    expect(ld.hasVariant[0].description).toBeUndefined();
  });

  it("OnlineStore sameAs includes the Yours3D JustDial listing; Sparky's sameAs doesn't", () => {
    const s = { ...settings, instagram: "yours3dindia", youtube: "https://youtube.com/@yours3dindia", linkedin: "", facebook: "" };
    const store = organizationLd(s, { refundPolicyPublished: true })[0] as { sameAs: string[] };
    expect(store.sameAs).toEqual([
      "https://www.instagram.com/yours3dindia",
      "https://youtube.com/@yours3dindia",
      "https://chatgpt.com/b/yours3dindia",
      "https://www.justdial.com/Bangalore/Yours-3D-India/080PXX80-XX80-261111011431-D9X4_BZDET",
      "https://www.indiamart.com/yours-3d-india/",
      "https://www.exportersindia.com/yours-3d-india/",
    ]);
    expect(YOURS3D_LISTINGS.some((u) => /sulekha/i.test(u))).toBe(false);
    process.env.SITE_THEME = "sparky";
    const sparky = organizationLd(s, { refundPolicyPublished: true })[0] as { sameAs: string[] };
    expect(sparky.sameAs).toEqual(["https://www.instagram.com/yours3dindia", "https://youtube.com/@yours3dindia"]);
  });

  it("/products is a CollectionPage listing every product page", () => {
    const ld = collectionPageLd({ name: "Catalog", description: "d", path: "/products", items: LIVE.map((p) => ({ name: p.name, path: `/products/${p.id}` })) });
    expect(ld["@type"]).toBe("CollectionPage");
    expect(ld.mainEntity.numberOfItems).toBe(7);
    expect(ld.mainEntity.itemListElement[6]).toMatchObject({ position: 7, url: expect.stringMatching(/\/products\/custom-keychains$/) });
  });
});

describe("related products and alt text", () => {
  it("each product page links to the next products in the catalog, wrapping round", () => {
    const ids = (id: string) => nextInCatalog(LIVE, id, 3).map((p) => p.id);
    expect(ids("solo-figurine")).toEqual(["couple-figurine", "family-figurine", "pet-figurine"]);
    expect(ids("pet-figurine")).toEqual(["custom-model", "religious-models", "custom-keychains"]);
    expect(ids("custom-keychains")).toEqual(["solo-figurine", "couple-figurine", "family-figurine"]);
    // Every product is linked from at least one other product page.
    const linked = new Set(LIVE.flatMap((p) => ids(p.id)));
    expect(linked.size).toBe(LIVE.length);
  });

  it("gallery photos get descriptive alt text from their title, product or caption", () => {
    const names = new Map([["couple-figurine", "Couple figurine"]]);
    const base = { title: "", caption: "", city: "", productId: null };
    // Round 2 (7 Dec 2026): the alt text also says what the photo is (tests/unit/all-india-r2.test.ts).
    expect(galleryAlt({ ...base, title: "Durga ma" }, names)).toBe("Durga ma: real photo of a finished custom 3D printed miniature");
    expect(galleryAlt({ ...base, productId: "couple-figurine", city: "Mysuru" }, names)).toBe("Couple figurine: real photo of a finished couple 3D miniature, made for a customer in Mysuru");
    expect(galleryAlt({ ...base, caption: "Graduation day piece" }, names)).toBe("Graduation day piece: real photo of a finished custom 3D printed miniature");
    expect(galleryAlt(base, names)).toBe("Real photo of a finished custom 3D printed miniature");
  });
});

describe("robots.txt", () => {
  it("Yours3D: no 'Allow: /' and no Host line; product photos stay crawlable; private paths stay blocked", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules.allow).toEqual(["/api/files/"]);
    expect(rules.disallow).toEqual(expect.arrayContaining(["/admin", "/api/", "/s/", "/order/"]));
    // Audit 19 Dec 2026: /cart, /chats and /images are noindex pages, so they stay crawlable for Google to see that.
    expect(rules.disallow).not.toContain("/cart");
    expect(r.host).toBeUndefined();
    expect(r.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it("Sparky3D Craft Co keeps its file unchanged", () => {
    process.env.SITE_THEME = "sparky";
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules.allow).toEqual(["/", "/api/files/"]);
    expect(r.host).toBeTruthy();
  });
});

describe("sitemap images", () => {
  const shop = "/api/files/407a7afe-9c0b-4870-8f6c-1c707a440f1b";
  const customer = "/api/files/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

  it("lists only public shop/gallery files and our own static images", () => {
    const pub = new Set([shop]);
    expect(sitemapImages(["/showcase/solo-print.webp", shop, `${shop}?w=480`, customer, "https://cdn.example.com/x.jpg", null, shop], pub)).toEqual([
      "/showcase/solo-print.webp",
      shop,
      `${shop}?w=480`,
    ]);
    expect(sitemapImages(["https://cdn.example.com/x.jpg"], pub, { allowExternal: true })).toEqual(["https://cdn.example.com/x.jpg"]);
  });

  it("gallery pieces need the customer's OK on record", () => {
    const items = [{ id: "a", consentAt: new Date("2026-11-20T00:00:00Z") }, { id: "b", consentAt: null }];
    expect(consentedGallery(items).map((g) => g.id)).toEqual(["a"]);
  });

  it("lastmod only from real saved dates", () => {
    expect(latestDate([null, undefined, ""])).toBeUndefined();
    expect(latestDate(["2026-11-01T10:00:00.000Z", new Date("2026-11-20T00:00:00Z")])?.toISOString()).toBe("2026-11-20T00:00:00.000Z");
  });
});

describe("HSTS header", () => {
  const req = () => new NextRequest("https://yours3dindia.com/products", { headers: { "user-agent": "Mozilla/5.0", "sec-fetch-dest": "document" } });

  it("Yours3D pages ask browsers to use HTTPS for a year, without includeSubDomains or preload", () => {
    const res = proxy(req());
    expect(res.headers.get("strict-transport-security")).toBe("max-age=31536000");
  });

  it("Sparky3D Craft Co is unchanged", () => {
    process.env.SITE_THEME = "sparky";
    expect(proxy(req()).headers.get("strict-transport-security")).toBeNull();
  });
});

describe("no GA4 or Meta Pixel on admin pages (Yours3D)", () => {
  const ids = { ga4Id: "G-6VVWG492EJ", metaPixelId: "4741309929484193", adsLead: "AW-18555220704/HedkCJnz9rMdEODl6I9F" };

  it("recognises the admin area", () => {
    for (const p of ["/admin", "/admin/", "/admin/analytics", "/admin/orders"]) expect(isAdminPath(p)).toBe(true);
    for (const p of ["/", "/administrator", "/products/solo-figurine", "/s/123", null]) expect(isAdminPath(p)).toBe(false);
  });

  it("admin pages load no Google tag and no Pixel; customer pages keep both", () => {
    expect(thirdPartyTags({ ...ids, pathname: "/admin/orders", excludeAdmin: true })).toEqual({ tagIds: [], metaPixelId: null });
    expect(thirdPartyTags({ ...ids, pathname: "/studio", excludeAdmin: true })).toEqual({ tagIds: ["G-6VVWG492EJ", "AW-18555220704"], metaPixelId: "4741309929484193" });
    expect(thirdPartyTags({ ...ids, pathname: "/order/abc", excludeAdmin: true }).tagIds).toHaveLength(2);
    // Sparky3D Craft Co (excludeAdmin off) is unchanged.
    expect(thirdPartyTags({ ...ids, pathname: "/admin", excludeAdmin: false }).tagIds).toHaveLength(2);
  });
});
