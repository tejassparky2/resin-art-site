import { afterEach, describe, expect, it } from "vitest";
import { wordCount } from "@/lib/answer-blocks";
import { COUPLE_GUIDE_LINKS, coupleAnswer, coupleFaqs, coupleSizeRows } from "@/lib/couple-page";
import { arrivalWindow } from "@/lib/delivery";
import { fillCatalogPrices, GIFT_GUIDES, giftGuide, guideIntro, guideMetaDescription } from "@/lib/gifts";
import { fitDescription } from "@/lib/seo";
import { galleryAlt, META_DESCRIPTION_MAX } from "@/lib/meta-text";
import { liveOrderBy, orderByLine } from "@/lib/occasions";
import { PAGE_UPDATED } from "@/lib/page-dates";
import { showcaseFor } from "@/lib/showcase";
import { productFirst } from "@/lib/sitemap-images";
import { DEFAULT_SETTINGS, type Product } from "@/lib/site-types";
import { galleryImageLd, productLd } from "@/lib/structured-data";

/**
 * Round 2 (7 Dec 2026), "rank all over India":
 * E1 Valentine's 2027 guide, E2 the couple product page, E3 real photos in image search.
 */
afterEach(() => {
  delete process.env.SITE_THEME;
  delete process.env.SITE_URL;
});

const sizes = (a: number, b: number, c: number) => [
  { id: "13cm", label: "Small · 13 cm", priceInr: a },
  { id: "15cm", label: "Standard · 15 cm", priceInr: b },
  { id: "18cm", label: "Large · 18 cm", priceInr: c },
];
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
const SOLO = product({ id: "solo-figurine", name: "Solo figurine", sizes: sizes(3499, 4499, 5499) });
const COUPLE = product({ id: "couple-figurine", name: "Couple figurine", sizes: sizes(5999, 6999, 7999) });
const window = arrivalWindow(DEFAULT_SETTINGS, new Date("2026-12-07T06:00:00Z"));

describe("E1: Valentine's guide", () => {
  const guide = giftGuide("valentines")!;
  const allText = () => JSON.stringify(guide);

  it("opens with the answer and makes no 'busiest time of the year' claim", () => {
    expect(guide.intro).toMatch(/^A couple 3D miniature is a personalised Valentine's Day gift made from your own photo/);
    expect(guide.intro).toContain("multi-colour PLA+");
    expect(guide.intro).toContain("delivered free anywhere in India");
    expect(allText()).not.toMatch(/busiest|is busy/i);
  });

  it("types no price and no order-by date: prices come from the catalog, the date from the delivery settings", () => {
    expect(allText()).not.toMatch(/₹|Rs\.?\s?\d/);
    expect(allText()).not.toMatch(/\b\d{1,2} (Jan|Feb)\b/);
    const filled = fillCatalogPrices(guide, [SOLO, COUPLE]);
    const price = filled.faqs.find((f) => f.question.startsWith("How much"))!;
    expect(price.answer).toContain("starts at ₹5,999");
    expect(price.answer).toContain("starts at ₹3,499");
    expect(JSON.stringify(filled.faqs)).not.toContain("{from:");
    // A product that is not in the catalog (or has no fixed price): the question is left out, never half-filled.
    const noCouple = fillCatalogPrices(guide, [SOLO]);
    expect(noCouple.faqs.some((f) => f.question.startsWith("How much"))).toBe(false);
    expect(noCouple.faqs.length).toBe(guide.faqs.length - 1);
    const quoted = fillCatalogPrices(guide, [SOLO, { ...COUPLE, sizes: [{ id: "x", label: "Any", priceInr: null }] }]);
    expect(quoted.faqs.some((f) => f.question.startsWith("How much"))).toBe(false);
  });

  it("carries the computed order-by date in the first paragraph and the meta description while it can be met", () => {
    const now = new Date("2026-12-07T06:00:00Z");
    const live = liveOrderBy(guide.occasion, window, now)!;
    expect(live).not.toBeNull();
    const line = orderByLine(live);
    expect(line).toMatch(/^Order by \w{3}, \d{1,2} (Jan|Feb) for delivery before Valentine's Day$/);
    expect(guideIntro(guide, line)).toBe(`${guide.intro} ${line}.`);
    const meta = fitDescription(guideMetaDescription(guide, line));
    expect(meta).toContain(`${line}.`);
    expect(meta.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    // After the cut-off the plain description returns, with no "order by the date shown" in a search snippet.
    const late = new Date("2027-02-10T06:00:00Z");
    expect(liveOrderBy(guide.occasion, arrivalWindow(DEFAULT_SETTINGS, late), late)).toBeNull();
    expect(guide.metaDescription).not.toMatch(/order by/i);
    expect(guide.metaDescription.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  });

  it("links to the four 'for him / for her' guides, and each of those (and the couples guide) links back", () => {
    expect(guide.callouts?.map((c) => c.href)).toEqual(["/gifts/for-boyfriend", "/gifts/for-girlfriend", "/gifts/for-husband", "/gifts/for-wife"]);
    expect(guide.calloutsTitle).toBe("Valentine's gifts for him and for her");
    for (const slug of ["for-couples", "for-boyfriend", "for-girlfriend", "for-husband", "for-wife"]) {
      expect(giftGuide(slug)!.callouts?.some((c) => c.href === "/gifts/valentines"), slug).toBe(true);
    }
    // Every callout points at a page that exists.
    const slugs = new Set(GIFT_GUIDES.map((g) => `/gifts/${g.slug}`));
    for (const c of guide.callouts ?? []) expect(slugs.has(c.href), c.href).toBe(true);
  });

  it("answers the questions people ask, in the confirmed facts only", () => {
    const q = guide.faqs.map((f) => f.question).join(" | ");
    expect(q).toContain("14 February");
    expect(q).toMatch(/boyfriend or husband/);
    expect(q).toMatch(/girlfriend or wife/);
    expect(q).toMatch(/another city/);
    const material = guide.faqs.find((f) => f.question.includes("resin"))!;
    expect(material.answer).toMatch(/multi-colour PLA\+/);
    expect(material.answer).toMatch(/no paint and no resin/);
    expect(allText()).not.toMatch(/hand[- ]painted|same[- ]day|\d+\+? (happy )?customers/i);
  });

  it("the six pages whose words changed carry today's date", () => {
    for (const slug of ["for-couples", "for-boyfriend", "for-girlfriend", "for-husband", "for-wife"]) {
      expect(PAGE_UPDATED[`/gifts/${slug}`], slug).toBe("2026-12-07");
    }
    // The Valentine's guide changed again on 8 Dec 2026 (New Year plan: trip ideas, the 20 cm size, new questions).
    expect(PAGE_UPDATED["/gifts/valentines"]).toBe("2026-12-19"); // couple-doll wording added 19 Dec
    expect(PAGE_UPDATED["/products/couple-figurine"]).toBe("2026-12-07");
  });
});

describe("E2: couple product page", () => {
  const facts = { brand: "Yours 3D India", city: "Bengaluru", product: COUPLE, window };

  it("the size table reads every size and price from the catalog", () => {
    expect(coupleSizeRows(COUPLE)).toEqual([
      { id: "13cm", label: "Small · 13 cm (5.1 in)", priceInr: 5999 },
      { id: "15cm", label: "Standard · 15 cm (5.9 in)", priceInr: 6999 },
      { id: "18cm", label: "Large · 18 cm (7.1 in)", priceInr: 7999 },
    ]);
    // A size without a fixed price is not listed; a changed price follows the catalog.
    const changed = { ...COUPLE, sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 6100 }, { id: "big", label: "Custom size", priceInr: null }] };
    expect(coupleSizeRows(changed)).toEqual([{ id: "13cm", label: "Small · 13 cm (5.1 in)", priceInr: 6100 }]);
  });

  it("the short answer names the brand, city, every price and the delivery window, in 90–170 words", () => {
    const a = coupleAnswer(facts);
    expect(a.question).toBe("What is a couple 3D miniature, and what does it cost in India?");
    expect(a.answer).toMatch(/^A couple 3D miniature is a small statue of two people on one base/);
    expect(a.answer).toContain("Yours 3D India makes it in Bengaluru in 3 sizes: Small · 13 cm (5.1 in) at ₹5,999, Standard · 15 cm (5.9 in) at ₹6,999 and Large · 18 cm (7.1 in) at ₹7,999.");
    expect(a.answer).toContain(`typically in ${window!.minDays}–${window!.maxDays} days`);
    expect(a.answer).toContain("no paint and no resin");
    expect(a.answer).toContain("free 3–4 cm black base");
    expect(wordCount(a.answer)).toBeGreaterThanOrEqual(90);
    expect(wordCount(a.answer)).toBeLessThanOrEqual(170);
    // Prices follow the catalog, and no delivery days are stated when the settings give none.
    const other = coupleAnswer({ ...facts, product: { ...COUPLE, sizes: sizes(6100, 7100, 8100) }, window: null });
    expect(other.answer).toContain("₹6,100");
    expect(other.answer).not.toContain("₹5,999");
    expect(other.answer).not.toMatch(/\d+–\d+ days/);
  });

  it("the questions cover the photo, pose, outfits, base, price, delivery, material and payment", () => {
    const faqs = coupleFaqs(facts);
    const q = faqs.map((f) => f.question).join(" | ");
    for (const word of ["photo", "pose", "outfits", "base", "cost", "all over India", "resin", "pay"]) expect(q, word).toContain(word);
    expect(faqs.find((f) => f.question.includes("cost"))!.answer).toContain("Small · 13 cm (5.1 in) at ₹5,999");
    expect(faqs.find((f) => f.question.includes("pay"))!.answer).toMatch(/pay in full/);
    const all = JSON.stringify(faqs);
    expect(all).not.toMatch(/hand[- ]painted|same[- ]day|\d+\+? (happy )?customers|%/i);
    // No prices to state: the price question goes, the rest stay.
    const quoted = coupleFaqs({ ...facts, product: { ...COUPLE, sizes: [{ id: "x", label: "Any", priceInr: null }] } });
    expect(quoted.some((f) => f.question.includes("cost"))).toBe(false);
    expect(quoted.length).toBe(faqs.length - 1);
  });

  it("links to the couple gift guides that exist", () => {
    const slugs = new Set(GIFT_GUIDES.map((g) => `/gifts/${g.slug}`));
    expect(COUPLE_GUIDE_LINKS.length).toBeGreaterThanOrEqual(4);
    for (const l of COUPLE_GUIDE_LINKS) expect(slugs.has(l.href), l.href).toBe(true);
    expect(COUPLE_GUIDE_LINKS.map((l) => l.href)).toContain("/gifts/valentines");
  });
});

describe("E3: real photos for image search", () => {
  const names = new Map([["couple-figurine", "Couple figurine"], ["solo-figurine", "Solo figurine"]]);
  const base = { title: "", caption: "", city: "", productId: null };

  it("alt text says what the photo is, not only the piece's name", () => {
    expect(galleryAlt({ ...base, title: "Narasimha" }, names)).toBe("Narasimha: real photo of a finished custom 3D printed miniature");
    expect(galleryAlt({ ...base, title: "Pixar couple figurine", productId: "couple-figurine", city: "Mysuru" }, names)).toBe(
      "Pixar couple figurine: real photo of a finished couple 3D miniature, made for a customer in Mysuru",
    );
    expect(galleryAlt({ ...base, productId: "solo-figurine" }, names)).toBe("Solo figurine: real photo of a finished 3D printed miniature of one person");
    expect(galleryAlt({ ...base, title: "Cute little Keychains" }, names)).toBe("Cute little Keychains: real photo of a finished 3D printed photo keychain");
    expect(galleryAlt({ ...base, title: "Semi realistic family figurine" }, names)).toContain("finished family 3D miniature");
    expect(galleryAlt({ ...base, caption: "Graduation day piece" }, names)).toBe("Graduation day piece: real photo of a finished custom 3D printed miniature");
    expect(galleryAlt(base, names)).toBe("Real photo of a finished custom 3D printed miniature");
    // Never long enough to read as stuffing.
    expect(galleryAlt({ ...base, title: "T".repeat(60), productId: "couple-figurine", city: "Thiruvananthapuram" }, names).length).toBeLessThanOrEqual(160);
  });

  it("a product page leads with its own real orders", () => {
    const items = [
      { id: "a", productId: "solo-figurine" },
      { id: "b", productId: null },
      { id: "c", productId: "couple-figurine" },
      { id: "d", productId: "couple-figurine" },
    ];
    expect(productFirst(items, "couple-figurine").map((g) => g.id)).toEqual(["c", "d", "a", "b"]);
    expect(productFirst(items, "pet-figurine").map((g) => g.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("the couple product's markup lists the real print photos after the catalog photo; each size keeps the catalog photo", () => {
    process.env.SITE_URL = "https://yours3dindia.com";
    const prints = showcaseFor("couple-figurine").map((s) => s.print);
    expect(prints).toEqual(["/showcase/couple-print.webp", "/showcase/saree-couple-print.webp"]);
    const ld = productLd(COUPLE, DEFAULT_SETTINGS, { reviews: [], rating: { average: 0, count: 0 }, refundPolicyPublished: true, extraImages: prints }) as {
      image: string[];
      hasVariant: { image: string[] }[];
    };
    expect(ld.image).toEqual([
      "https://yours3dindia.com/api/files/11111111-1111-4111-8111-111111111111",
      "https://yours3dindia.com/showcase/couple-print.webp",
      "https://yours3dindia.com/showcase/saree-couple-print.webp",
    ]);
    expect(ld.hasVariant[0].image).toEqual(["https://yours3dindia.com/api/files/11111111-1111-4111-8111-111111111111"]);
    // No catalog photo: still no Product markup at all (never a listing built on other pictures).
    expect(productLd({ ...COUPLE, imageUrl: null }, DEFAULT_SETTINGS, { reviews: [], rating: { average: 0, count: 0 }, refundPolicyPublished: true, extraImages: prints })).toBeNull();
  });

  it("Sparky3D Craft Co: no showcase photos and unchanged product markup", () => {
    process.env.SITE_THEME = "sparky";
    expect(showcaseFor("couple-figurine")).toEqual([]);
    const ld = productLd(COUPLE, DEFAULT_SETTINGS, { reviews: [], rating: { average: 0, count: 0 }, refundPolicyPublished: true, extraImages: ["/showcase/couple-print.webp"] }) as { image: string[] };
    expect(ld.image).toHaveLength(1);
  });

  it("a recent-order photo's ImageObject names the piece, its size and the shop as creator", () => {
    process.env.SITE_URL = "https://yours3dindia.com";
    const ld = galleryImageLd({
      imageUrl: "/api/files/22222222-2222-4222-8222-222222222222",
      name: "Pixar couple figurine: real photo of a finished couple 3D miniature",
      createdAt: new Date("2026-12-05T10:00:00Z"),
      brand: "Yours 3D India",
      width: 1200,
      height: 1600,
    });
    expect(ld).toMatchObject({
      "@type": "ImageObject",
      contentUrl: "https://yours3dindia.com/api/files/22222222-2222-4222-8222-222222222222",
      name: "Pixar couple figurine: real photo of a finished couple 3D miniature",
      datePublished: "2026-12-05",
      width: 1200,
      height: 1600,
      creator: { "@type": "Organization", "@id": "https://yours3dindia.com/#organization", name: "Yours 3D India" },
      creditText: "Yours 3D India",
      license: "https://yours3dindia.com/terms",
      acquireLicensePage: "https://yours3dindia.com/contact",
    });
    expect(ld).not.toHaveProperty("caption");
  });
});
