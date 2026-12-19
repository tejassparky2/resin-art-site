import { afterEach, describe, expect, it } from "vitest";
import { corporateTitle } from "@/lib/bulk-pages";
import { BULK_LONG_MIN_QTY, bulkApproveBy, bulkLongLine, bulkTimingLine, daysUntil, usesLongBulkTiming } from "@/lib/bulk-timing";
import { arrivalWindow, isoDay } from "@/lib/delivery";
import { DELIVERY_CITIES, deliveryIndiaFaq, deliveryIndiaText, homeCityLine, totalDaysLine } from "@/lib/delivery-india";
import { buildGuide, buildGuides, GUIDE_SLUGS, guidePath, guideText, seasonRows } from "@/lib/guides";
import { PAGE_UPDATED } from "@/lib/page-dates";
import { calculatorUsesBulkTiming, evaluateBulkTargetDate } from "@/lib/price-calculator";
import {
  OTHER_SELLERS,
  otherSellerPriceRange,
  ownSellerRow,
  SELLER_TABLE_HEAD,
  SELLERS_CHECKED,
  sellerFaqs,
  sellerPlaceLabel,
  sellerPriceInr,
  sellerRows,
  sellerTableRows,
} from "@/lib/sellers-compared";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS, type PriceList, type Product } from "@/lib/site-types";
import { articleLd, serviceOfferLd } from "@/lib/structured-data";
import { sparkyOldLink } from "@/lib/theme";

/**
 * Compete plan (7 Dec 2026): sellers compared, delivery across India, /guides,
 * corporate Service/Offer markup and the owner's corporate timing. Prices are
 * dummy test values, so a hard-coded price in the copy shows up as a failure.
 */
const sizes = (a: number, b: number, c: number, bulk?: [number, number, number]) => [
  { id: "13cm", label: "Small · 13 cm", priceInr: a, ...(bulk ? { bulkMinQty: 10, bulkPriceInr: bulk[0] } : {}) },
  { id: "15cm", label: "Standard · 15 cm", priceInr: b, ...(bulk ? { bulkMinQty: 10, bulkPriceInr: bulk[1] } : {}) },
  { id: "18cm", label: "Large · 18 cm", priceInr: c, ...(bulk ? { bulkMinQty: 10, bulkPriceInr: bulk[2] } : {}) },
];
const product = (p: Pick<Product, "id" | "name" | "sizes">): Product => ({ tagline: "", description: "", imageUrl: null, images: [], aiNotes: "", active: true, sortOrder: 0, ...p });
const CATALOG = [
  product({ id: "solo-figurine", name: "Solo figurine", sizes: sizes(3111, 4111, 5111, [2111, 2611, 3611]) }),
  product({ id: "couple-figurine", name: "Couple figurine", sizes: sizes(5222, 6222, 7222, [4222, 5022, 6022]) }),
  product({ id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "std", label: "Standard", priceInr: 955, bulkMinQty: 10, bulkPriceInr: 577 }] }),
];
const PRICES: PriceList = { ...DEFAULT_PRICE_LIST, familyBase3: 7333, familySizeStep: 1111, familyExtraPerson: 1666, petBase: 2777, personPlusBase: 5888, corporateEach: 2444, corporateMinQty: 12 };
const WINDOW = arrivalWindow(DEFAULT_SETTINGS);
const FACTS = { brand: "Yours3D", city: "Bengaluru", products: CATALOG, priceList: PRICES, window: WINDOW, now: new Date("2026-12-07T06:00:00Z") };

/** Words the owner's rules forbid in this content. */
const BANNED = [/\bonline\b/i, /gst invoice/i, /tax invoice/i, /\bfunko\b/i, /\bpixar\b/i, /\bdisney\b/i, /any quantity/i, /whatever the quantity/i];

afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("sellers in India compared", () => {
  it("every other seller has a source, a place, a rupee starting price and the checked date", () => {
    expect(SELLERS_CHECKED).toBe("2026-12-07");
    expect(OTHER_SELLERS.length).toBeGreaterThanOrEqual(5);
    for (const s of OTHER_SELLERS) {
      expect(s.source.length, s.name).toBeGreaterThan(3);
      expect(s.madeIn.length, s.name).toBeGreaterThan(2);
      expect(sellerPriceInr(s), s.name).toBeGreaterThan(0);
      expect(s.ours).toBeFalsy();
    }
    const names = OTHER_SELLERS.map((s) => s.name);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });

  it("the prices checked on 7 Dec 2026 are the ones in the table", () => {
    const price = (name: string) => sellerPriceInr(OTHER_SELLERS.find((s) => s.name === name)!);
    expect(price("Bombay Print Lab")).toBe(2299);
    expect(price("Everything 3D India")).toBe(4499);
    expect(price("Huminity")).toBe(4999);
    expect(price("IdeaFarms")).toBe(2000);
    expect(price("My Miniature")).toBe(3000);
    expect(price("Myprus")).toBe(1499);
    expect(price("ThreeDots Creations")).toBe(1499);
    expect(otherSellerPriceRange()).toEqual({ min: 1499, max: 4999 });
  });

  it("our row comes from the live catalog and delivery settings, first in the table", () => {
    const rows = sellerRows({ brand: "Yours3D", city: "Bengaluru", from: 3111, fromSize: "13 cm", window: WINDOW });
    expect(rows[0].ours).toBe(true);
    expect(rows[0].startingPrice).toBe("₹3,111 for one person (13 cm)");
    expect(rows[0].delivery).toContain(`${WINDOW!.minDays}–${WINDOW!.maxDays} days`);
    expect(ownSellerRow({ brand: "Yours3D", city: "Bengaluru", from: null, window: null }).startingPrice).toBe("See the price guide");
    const cells = sellerTableRows(rows);
    expect(cells[0]).toHaveLength(SELLER_TABLE_HEAD.length);
    expect(cells[0][0]).toBe("Yours3D (Bengaluru)");
  });

  it("says 'based in' where a seller's site gives only an address", () => {
    expect(sellerPlaceLabel(OTHER_SELLERS.find((s) => s.name === "Huminity")!)).toBe("Based in Noida");
    expect(sellerPlaceLabel(OTHER_SELLERS.find((s) => s.name === "IdeaFarms")!)).toBe("Made in Pune");
  });

  it("questions name every seller, use the live price and stay neutral", () => {
    const faqs = sellerFaqs({ brand: "Yours3D", city: "Bengaluru", from: 3111, window: WINDOW });
    const text = JSON.stringify(faqs);
    for (const s of OTHER_SELLERS) expect(text).toContain(s.name);
    expect(text).toContain("₹3,111");
    expect(text).toContain("₹1,499 to ₹4,999");
    for (const w of [...BANNED, /\bworse\b/i, /\bbad\b/i, /\bscam/i, /\bfake\b/i, /\bcheap\b/i]) expect(text).not.toMatch(w);
    for (const w of BANNED) expect(JSON.stringify(OTHER_SELLERS)).not.toMatch(w);
  });
});

describe("delivery across India", () => {
  const f = { brand: "Yours3D", city: "Bengaluru", window: WINDOW };

  it("names the cities and gives one time for all of India, from the settings", () => {
    const text = deliveryIndiaText(f);
    for (const c of DELIVERY_CITIES) expect(text).toContain(c);
    expect(text).toContain(`${WINDOW!.minDays}–${WINDOW!.maxDays} days in total from order`);
    expect(text).toContain("Bengaluru usually arrive in 5–6 days");
    expect(DELIVERY_CITIES).toEqual(["Mumbai", "Delhi NCR", "Hyderabad", "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Lucknow", "Kochi", "Chandigarh"]);
  });

  it("never gives a day count for a named city other than Bengaluru", () => {
    const all = `${deliveryIndiaText(f)} ${JSON.stringify(deliveryIndiaFaq(f))}`;
    for (const c of DELIVERY_CITIES) expect(all).not.toMatch(new RegExp(`${c}[^.]*?\\d+\\s*(–\\s*\\d+\\s*)?days`));
  });

  it("the Bengaluru figure only while pieces are made there; no window, no days", () => {
    expect(homeCityLine("Bangalore")).not.toBeNull();
    expect(homeCityLine("Pune")).toBeNull();
    expect(totalDaysLine(null)).toBeNull();
    const faq = deliveryIndiaFaq({ ...f, window: null, city: "Pune" });
    expect(faq.question).toBe("Do you deliver to Mumbai, Delhi NCR, Hyderabad, Chennai, Pune and Kolkata?");
    expect(faq.answer).not.toMatch(/\d+\s*days/);
  });
});

describe("guides", () => {
  const guides = buildGuides(FACTS);

  it("ten articles with unique slugs, in the sitemap's date list", () => {
    expect(guides).toHaveLength(10);
    expect(new Set(GUIDE_SLUGS).size).toBe(10);
    expect(guides.map((g) => g.slug)).toEqual(GUIDE_SLUGS);
    expect(PAGE_UPDATED["/guides"]).toBe("2026-12-14");
    for (const g of guides) expect(PAGE_UPDATED[guidePath(g.slug)], g.slug).toBe(g.published ?? "2026-12-07");
    expect(buildGuide("no-such-guide", FACTS)).toBeNull();
  });

  it("each has a 2–3 sentence answer, a short title, questions, links and a table where useful", () => {
    for (const g of guides) {
      const sentences = g.answer.answer.split(/(?<=[.!?])\s+(?=[A-Z₹])/).filter(Boolean);
      expect(sentences.length, g.slug).toBeGreaterThanOrEqual(2);
      expect(sentences.length, g.slug).toBeLessThanOrEqual(3);
      expect(g.metaTitle.length, g.slug).toBeLessThanOrEqual(43);
      expect(g.faqs.length, g.slug).toBeGreaterThanOrEqual(3);
      expect(g.links.length, g.slug).toBeGreaterThanOrEqual(3);
      for (const l of g.links) expect(l.href.startsWith("/"), l.href).toBe(true);
    }
    const withTable = guides.filter((g) => g.sections.some((s) => s.blocks.some((b) => b.kind === "table")));
    expect(withTable.length).toBeGreaterThanOrEqual(5);
  });

  it("every price comes from the catalog and price list passed in", () => {
    const text = guides.map(guideText).join(" ");
    for (const p of ["₹3,111", "₹5,222", "₹7,333", "₹2,777", "₹5,888", "₹2,444", "₹955"]) expect(text).toContain(p);
    // Owner defaults must not leak in when the live price list differs.
    for (const p of ["₹2,499", "₹7,499", "₹5,499", "₹3,999"]) expect(text).not.toContain(p);
    // 12 people at ₹2,444 = ₹29,328.
    expect(guideText(buildGuide("corporate-mini-me-figurines-cost", FACTS)!)).toContain("₹29,328");
  });

  it("follows the owner's rules: no 'online', no GST invoice, no trademarks, no 'any quantity'", () => {
    for (const g of guides) for (const w of BANNED) expect(guideText(g), `${g.slug} ${w}`).not.toMatch(w);
  });

  it("corporate guide: the owner's timing (up to 39 normal, 40+ about 18–20 days), packaging and one-address delivery", () => {
    const text = guideText(buildGuide("corporate-mini-me-figurines-cost", FACTS)!);
    expect(text).toContain(`Up to 39 figurines arrive within ${WINDOW!.minDays}–${WINDOW!.maxDays} days in total`);
    expect(text).toContain("40 or more pieces: about 18–20 days to ship after all the designs are approved");
    expect(text).toContain("Custom packaging is available on request");
    expect(text).toContain("logo on the gift box or a card");
    expect(text).not.toMatch(/each person's (home )?address/);
  });

  it("order-by dates count back the slowest delivery plus 2 days to approve", () => {
    const rows = seasonRows(WINDOW, FACTS.now);
    expect(rows.map((r) => r.slug)).toEqual(["christmas", "new-year", "valentines"]);
    const xmas = rows[0];
    expect(isoDay(xmas.date)).toBe("2026-12-25");
    expect(isoDay(xmas.orderBy)).toBe(isoDay(new Date(Date.UTC(2026, 11, 25 - (WINDOW!.maxDays + 2)))));
    expect(seasonRows(null)).toEqual([]);
    const text = guideText(buildGuide("gift-order-by-dates", FACTS)!);
    expect(text).toContain(`at least ${WINDOW!.maxDays + 2} days`);
  });

  it("guides are Yours3D only: Sparky3D Craft Co redirects /guides", () => {
    process.env.SITE_THEME = "sparky";
    expect(sparkyOldLink("/guides")).toBe("/3d-miniature-comparison");
    expect(sparkyOldLink(guidePath(GUIDE_SLUGS[0]))).toBe("/3d-miniature-comparison");
  });
});

describe("corporate and bulk timing (owner, 7 Dec 2026)", () => {
  it("up to 39 figurines follow the settings; 40 or more take about 18–20 days after approval", () => {
    expect(BULK_LONG_MIN_QTY).toBe(40);
    expect(usesLongBulkTiming(39)).toBe(false);
    expect(usesLongBulkTiming(40)).toBe(true);
    expect(bulkLongLine()).toBe("40 or more pieces: about 18–20 days to ship after all the designs are approved.");
    expect(bulkTimingLine({ minDays: 7, maxDays: 10 })).toBe(
      "Up to 39 figurines arrive within 7–10 days in total, often sooner, the same as a single piece. 40 or more pieces: about 18–20 days to ship after all the designs are approved.",
    );
    expect(bulkTimingLine(null)).not.toMatch(/7–10/);
  });

  it("the last day to approve a 40+ order: 20 days to ship plus the slowest courier time", () => {
    expect(isoDay(bulkApproveBy(new Date("2027-01-01T00:00:00Z"), 3)!)).toBe("2026-12-09");
    expect(bulkApproveBy(new Date("2027-01-01T00:00:00Z"), null)).toBeNull();
    expect(daysUntil(new Date("2026-12-09T00:00:00Z"), new Date("2026-12-07T06:00:00Z"))).toBe(2);
  });

  it("the calculator switches only at 40 figurines, never for keychains", () => {
    expect(calculatorUsesBulkTiming("corporate", 10)).toBe(false);
    expect(calculatorUsesBulkTiming("corporate", 39)).toBe(false);
    expect(calculatorUsesBulkTiming("corporate", 40)).toBe(true);
    expect(calculatorUsesBulkTiming("solo", 45)).toBe(true);
    expect(calculatorUsesBulkTiming("keychain", 100)).toBe(false);
    const now = new Date("2026-12-07T06:00:00Z");
    expect(evaluateBulkTargetDate("2027-01-01", 3, now)).toMatchObject({ status: "safe" });
    expect(evaluateBulkTargetDate("2027-01-01", 3, now)!.text).toContain("approve all the designs by");
    expect(evaluateBulkTargetDate("2026-12-20", 3, now)).toMatchObject({ status: "too-soon" });
    expect(evaluateBulkTargetDate("not-a-date", 3, now)).toBeNull();
  });

  it("corporate title leads with India and fits about 60 characters with the brand", () => {
    const t = corporateTitle(2499, 10);
    expect(t).toBe("Corporate Gifts India: Mini-Me ₹2,499 (10+)");
    expect(`${t} | Yours 3D India`.length).toBeLessThanOrEqual(62);
  });
});

describe("structured data", () => {
  it("Service + Offer: unit price and minimum quantity from the figures passed in, no tax flag", () => {
    const ld = serviceOfferLd({ name: "Corporate", description: "d", path: "/corporate-gifts", serviceType: "s", offers: [{ name: "Each", priceInr: 2444, minQty: 12 }] })!;
    expect(ld["@type"]).toBe("Service");
    expect(ld.areaServed).toEqual({ "@type": "Country", name: "India" });
    const offer = ld.offers as Record<string, unknown> & { priceSpecification: Record<string, unknown>; eligibleQuantity: Record<string, unknown> };
    expect(offer["@type"]).toBe("Offer");
    expect(offer.price).toBe(2444);
    expect(offer.priceCurrency).toBe("INR");
    expect(offer.eligibleQuantity.minValue).toBe(12);
    expect(offer.priceSpecification["@type"]).toBe("UnitPriceSpecification");
    expect(JSON.stringify(ld)).not.toContain("valueAddedTaxIncluded");
  });

  it("several offers become an AggregateOffer; nothing priced or Sparky3D gives null", () => {
    const ld = serviceOfferLd({ name: "Bulk", description: "d", path: "/bulk-3d-miniatures", serviceType: "s", offers: [{ name: "A", priceInr: 2111, minQty: 10 }, { name: "B", priceInr: 3611, minQty: 10 }, { name: "C", priceInr: 0, minQty: 10 }] })!;
    expect(ld.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: 2111, highPrice: 3611, offerCount: 2 });
    expect(serviceOfferLd({ name: "x", description: "d", path: "/x", serviceType: "s", offers: [] })).toBeNull();
    process.env.SITE_THEME = "sparky";
    expect(serviceOfferLd({ name: "x", description: "d", path: "/x", serviceType: "s", offers: [{ name: "A", priceInr: 1, minQty: 1 }] })).toBeNull();
    expect(articleLd({ headline: "h", description: "d", path: "/guides/x", datePublished: "2026-12-07" })).toBeNull();
  });

  it("Article: the shop as author and publisher, never dated before publishing", () => {
    const ld = articleLd({ headline: "h", description: "d", path: "/guides/x", datePublished: "2026-12-07", dateModified: new Date("2026-12-01T00:00:00Z") })!;
    expect(ld["@type"]).toBe("Article");
    expect(ld.author).toEqual(ld.publisher);
    expect(ld.dateModified).toBe("2026-12-07");
  });
});
