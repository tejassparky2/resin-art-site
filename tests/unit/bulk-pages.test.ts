import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  AWARDS_PATH,
  AWARDS_TITLE,
  awardsContent,
  BULK_MINIATURES_PATH,
  bulkMiniaturesContent,
  bulkMiniaturesTitle,
  bulkRows,
  corporateExtras,
  corporatePrice,
  FIFTY_PLUS_LINE,
  FORBIDDEN_WORDS,
  keychainBulkExamples,
  PIGGY_BANK_ID,
  RETURN_GIFTS_PATH,
  returnGiftsContent,
  returnGiftsTitle,
} from "@/lib/bulk-pages";
import { arrivalWindow } from "@/lib/delivery";
import { fillGuidePrices, giftGuide } from "@/lib/gifts";
import { META_DESCRIPTION_MAX } from "@/lib/meta-text";
import { PAGE_UPDATED } from "@/lib/page-dates";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS, type Product } from "@/lib/site-types";
import { sparkyNoindex, sparkyOldLink } from "@/lib/theme";

/**
 * Bulk and return-gift pages (plan of 3 Dec 2026). Every price comes from the
 * catalog passed in; the numbers below are dummy test values, chosen so a
 * hard-coded price in the copy would show up as a failure.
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
  product({ id: "pet-figurine", name: "Pet figurine", sizes: sizes(2333, 3333, 4333) }),
  product({ id: "religious-models", name: "Religious Models", sizes: sizes(3444, 4444, 5444, [1944, 2944, 3944]) }),
  product({ id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "std", label: "Standard", priceInr: 955, bulkMinQty: 10, bulkPriceInr: 577 }] }),
];
/** The owner raises every price: the copy must follow. */
const REPRICED = CATALOG.map((p) => ({ ...p, sizes: p.sizes.map((z) => ({ ...z, priceInr: (z.priceInr ?? 0) + 100, ...(z.bulkPriceInr ? { bulkPriceInr: z.bulkPriceInr + 10 } : {}) })) }));
const S = { brandName: "Yours3D", city: "Bengaluru", window: arrivalWindow(DEFAULT_SETTINGS) };

const allContent = (products: Product[]) =>
  JSON.stringify([
    returnGiftsContent(products, S),
    bulkMiniaturesContent(products, S),
    awardsContent(products, S),
    corporateExtras(products, DEFAULT_PRICE_LIST),
  ]);

afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("titles and descriptions", () => {
  it("return gifts: the keychain's live bulk price, 60 characters at most", () => {
    expect(returnGiftsTitle(CATALOG)).toBe("3D Printed Return Gifts: Photo Keychains, ₹577 Each (10+)");
    expect(returnGiftsTitle(REPRICED)).toBe("3D Printed Return Gifts: Photo Keychains, ₹587 Each (10+)");
    expect(returnGiftsTitle([])).toBe("3D Printed Return Gifts: Custom Photo Keychains");
    const noBulk = CATALOG.map((p) => (p.id === "custom-keychains" ? { ...p, sizes: [{ id: "std", label: "Standard", priceInr: 955 }] } : p));
    expect(returnGiftsTitle(noBulk)).toBe("3D Printed Return Gifts: Photo Keychains from ₹955");
    for (const c of [CATALOG, REPRICED, [], noBulk]) expect(returnGiftsTitle(c).length).toBeLessThanOrEqual(60);
  });

  it("bulk miniatures: the solo figurine's live bulk price", () => {
    expect(bulkMiniaturesTitle(CATALOG)).toBe("Bulk 3D Miniatures from Photos: ₹2,111 Each for 10+");
    expect(bulkMiniaturesTitle(REPRICED)).toBe("Bulk 3D Miniatures from Photos: ₹2,121 Each for 10+");
    expect(bulkMiniaturesTitle([])).toBe("Bulk 3D Miniatures from Photos for Groups and Teams");
    expect(bulkMiniaturesTitle(CATALOG).length).toBeLessThanOrEqual(60);
    expect(bulkMiniaturesTitle([]).length).toBeLessThanOrEqual(60);
  });

  it("award mementos: a fixed title under 60 characters", () => {
    expect(AWARDS_TITLE).toBe("Employee Award Mementos: The Winner's Own 3D Figure");
    expect(AWARDS_TITLE.length).toBeLessThanOrEqual(60);
  });

  it("descriptions are whole sentences of 155 characters at most, with live prices", () => {
    for (const c of [returnGiftsContent(CATALOG, S), bulkMiniaturesContent(CATALOG, S), awardsContent(CATALOG, S)]) {
      expect(c.description.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
      expect(c.description).toMatch(/\.$/);
    }
    expect(returnGiftsContent(CATALOG, S).description).toContain("₹577 each for 10 or more");
    expect(bulkMiniaturesContent(REPRICED, S).description).toContain("₹2,121 each for 10 or more");
    expect(awardsContent(CATALOG, S).description).toContain("from ₹3,111");
  });
});

describe("prices come from the catalog", () => {
  it("rows carry every priced size with cm and inches, and the bulk price", () => {
    expect(bulkRows(CATALOG, ["solo-figurine"])).toEqual([
      { productId: "solo-figurine", product: "Solo figurine", size: "Small · 13 cm (5.1 in)", each: 3111, bulkEach: 2111, bulkMinQty: 10 },
      { productId: "solo-figurine", product: "Solo figurine", size: "Standard · 15 cm (5.9 in)", each: 4111, bulkEach: 2611, bulkMinQty: 10 },
      { productId: "solo-figurine", product: "Solo figurine", size: "Large · 18 cm (7.1 in)", each: 5111, bulkEach: 3611, bulkMinQty: 10 },
    ]);
    expect(bulkRows(CATALOG, ["pet-figurine"])[0].bulkEach).toBeNull();
    expect(bulkRows([], ["solo-figurine"])).toEqual([]);
  });

  it("return gifts: keychain and couple rows, the summary and FAQs follow the catalog", () => {
    const c = returnGiftsContent(CATALOG, S);
    expect(c.priceRows).toEqual([
      ["Photo keychain (2.5D)", "₹955", "₹577 each for 10 or more"],
      ["Couple figurine, Small · 13 cm (5.1 in)", "₹5,222", "₹4,222 each for 10 or more"],
    ]);
    expect(c.summary).toContain("₹955, or ₹577 each for 10 or more, even when every keychain has a different name or photo");
    expect(c.cartQty).toBe(10);
    expect(JSON.stringify(c.faqs)).toContain("₹577 each starts at 10 keychains. Under 10, each keychain is ₹955");
    const r = returnGiftsContent(REPRICED, S);
    expect(r.priceRows[0]).toEqual(["Photo keychain (2.5D)", "₹1,055", "₹587 each for 10 or more"]);
    expect(r.summary).toContain("₹587 each");
  });

  it("the housewarming section names the religious model's own price, never a same-deity bulk price", () => {
    const text = returnGiftsContent(CATALOG, S).sections.find((x) => x.id === "housewarming")!.text;
    expect(text).toContain("from ₹3,444");
    expect(text).not.toContain("₹1,944");
  });

  it("bulk miniatures: every solo and couple size", () => {
    const c = bulkMiniaturesContent(CATALOG, S);
    expect(c.priceRows).toHaveLength(6);
    expect(c.priceRows[3]).toEqual(["Couple figurine, Small · 13 cm (5.1 in)", "₹5,222", "₹4,222 each for 10 or more"]);
    expect(c.summary).toContain("A single figurine is ₹3,111, or ₹2,111 each for 10 or more of the same size");
  });

  it("award mementos: solo sizes only", () => {
    const c = awardsContent(CATALOG, S);
    expect(c.priceRows.map((r) => r[0])).toEqual(["Solo figurine, Small · 13 cm (5.1 in)", "Solo figurine, Standard · 15 cm (5.9 in)", "Solo figurine, Large · 18 cm (7.1 in)"]);
    expect(c.summary).toContain("₹3,111, or ₹2,111 each for 10 or more");
  });

  it("with an empty catalog the pages name no price", () => {
    expect(JSON.stringify([returnGiftsContent([], S), bulkMiniaturesContent([], S), awardsContent([], S)])).not.toMatch(/₹\d/);
  });

  it("corporate: the price list and the catalog, the under-₹3,000 note only while it is true", () => {
    const pl = { ...DEFAULT_PRICE_LIST, corporateEach: 2222, corporateMinQty: 12 };
    const c = corporateExtras(CATALOG, pl);
    expect(corporatePrice(pl)).toBe("₹2,222 each for 12 or more");
    expect(c.budget?.text).toContain("₹2,222 each for 12 or more");
    expect(c.budget?.text).toContain("₹577 each for 10 or more");
    expect(c.ways.text).toContain("12 pieces of the same size");
    expect(c.priceRows.at(-1)).toEqual(["Photo keychain (2.5D)", "₹955", "₹577 each for 10 or more"]);
    expect(corporateExtras(CATALOG, { ...pl, corporateEach: 3200 }).budget).toBeNull();
    expect(c.faqs.map((f) => f.question)).toEqual(["Can we order 10 different people and still get the bulk price?", "What if we have more than 20 people?"]);
  });

  it("keychain page: what 10 and 25 cost, never a price for 50 or more", () => {
    expect(keychainBulkExamples({ bulkEach: 577, bulkMinQty: 10 })).toEqual([
      { qty: 10, total: 5770 },
      { qty: 25, total: 14425 },
    ]);
    expect(keychainBulkExamples({ bulkEach: null, bulkMinQty: null })).toEqual([]);
    expect(keychainBulkExamples({ bulkEach: 577, bulkMinQty: 30 })).toEqual([{ qty: 30, total: 17310 }]);
    expect(FIFTY_PLUS_LINE).toBe("For 50 or more, ask us for a better price.");
  });
});

describe("words", () => {
  it("never says full-colour, resin, Roz3D or a trademark style, in the helpers or the page files", () => {
    const files = [
      "lib/bulk-pages.ts",
      "app/(site)/3d-printed-return-gifts/page.tsx",
      "app/(site)/bulk-3d-miniatures/page.tsx",
      "app/(site)/employee-award-mementos/page.tsx",
      "app/(site)/corporate-gifts/page.tsx",
      "components/site/keychain-guide.tsx",
      "components/site/bulk-page-parts.tsx",
      "components/site/corporate-form.tsx",
    ];
    // The list of forbidden words itself lives in lib/bulk-pages.ts: check its copy, not that one line.
    const sources = files.map((f) => readFileSync(f, "utf8").replace(/export const FORBIDDEN_WORDS = .*\r?\n/, ""));
    for (const text of [allContent(CATALOG), allContent([]), ...sources]) {
      for (const w of FORBIDDEN_WORDS) expect(text).not.toMatch(w);
      expect(text).not.toMatch(/roz3d\.com/i);
    }
  });

  it("leaves out what the owner hasn't confirmed: sample price, GST, kids' safety, logo keychains, free delivery to many addresses", () => {
    const text = allContent(CATALOG);
    expect(text).not.toMatch(/\bGST\b|invoice|sample|small parts|choking|safe for (small )?children|logo keychain/i);
    expect(text).not.toMatch(/free (delivery|shipping) to (each|every|many|different) address/i);
    expect(text).not.toMatch(/whatever the quantity|any quantity/i);
    // The 50+ price is "ask us", with no number.
    expect(text).not.toMatch(/50 or more[^"]*₹/);
  });

  it("says multi-colour, and each page has an answer-first summary with the brand and the city", () => {
    for (const c of [returnGiftsContent(CATALOG, S), bulkMiniaturesContent(CATALOG, S), awardsContent(CATALOG, S)]) {
      expect(c.summary.startsWith("Yours3D makes")).toBe(true);
      expect(c.faqs.length).toBeGreaterThanOrEqual(5);
      for (const f of c.faqs) expect(f.answer.length).toBeGreaterThan(10);
    }
    expect(returnGiftsContent(CATALOG, S).summary).toContain("multiple colours in Bengaluru");
  });
});

describe("site wiring", () => {
  it("the new pages have a real edit date for the sitemap", () => {
    expect(PAGE_UPDATED[RETURN_GIFTS_PATH]).toBe("2026-12-03");
    // Compete plan (7 Dec 2026): corporate title, timing and packaging; bulk page timing line.
    // 10 Dec 2026: corporate brochure button and the ₹2,099 corporate price.
    for (const p of [AWARDS_PATH, BULK_MINIATURES_PATH, "/corporate-gifts"]) expect(PAGE_UPDATED[p]).toBe("2026-12-10");
  });

  it("Sparky3D Craft Co redirects the three pages to its corporate page and leaves them out", () => {
    expect(sparkyOldLink(RETURN_GIFTS_PATH)).toBeNull();
    process.env.SITE_THEME = "sparky";
    for (const p of [RETURN_GIFTS_PATH, BULK_MINIATURES_PATH, AWARDS_PATH]) {
      expect(sparkyOldLink(p)).toBe("/corporate-gifts");
      expect(sparkyNoindex(p)).toBe(true);
    }
    expect(sparkyOldLink("/corporate-gifts")).toBeNull();
  });

  it("the New Year guide's team idea and FAQ carry the live corporate price", () => {
    const guide = giftGuide("new-year")!;
    expect(JSON.stringify(guide)).not.toMatch(/₹/);
    const filled = fillGuidePrices(guide, { corporateEach: 2333, corporateMinQty: 11 });
    expect(filled.ideas.find((i) => i.title === "For the team")!.text).toContain("₹2,333 each for 11 or more");
    expect(filled.faqs.find((f) => f.question === "Can I order for several people at once?")!.answer).toContain("₹2,333 each for 11 or more");
    expect(JSON.stringify(filled)).not.toContain("{corporatePrice}");
  });

  it("the birthday guide points its return-gifts callout to the new page", () => {
    expect(giftGuide("birthday")!.callouts?.some((c) => c.href === RETURN_GIFTS_PATH)).toBe(true);
  });

  it("the IndexNow list holds the pages changed in this build", () => {
    const lines = readFileSync("scripts/indexnow-urls.txt", "utf8").split(/\r?\n/).filter((l) => l.startsWith("/"));
    for (const p of [RETURN_GIFTS_PATH, BULK_MINIATURES_PATH, AWARDS_PATH, "/corporate-gifts", "/products/custom-keychains", "/gifts/new-year"]) expect(lines).toContain(p);
    // The price guide waits until after 25 Dec.
    expect(lines).not.toContain("/3d-miniature-price-in-india");
  });
});

describe("name piggy bank on the return-gifts page (owner, 3 Dec 2026)", () => {
  const piggy = product({ id: PIGGY_BANK_ID, name: "Name Piggy Bank", sizes: [{ id: "standard", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 599 }] });
  it("shows its price row and section only when the product is in the live catalog", () => {
    const without = returnGiftsContent(CATALOG, S);
    expect(without.sections.some((x) => x.id === "piggy-bank")).toBe(false);
    expect(without.priceRows.some((r) => r[0] === "Name piggy bank")).toBe(false);
    const withIt = returnGiftsContent([...CATALOG, piggy], S);
    expect(withIt.priceRows).toContainEqual(["Name piggy bank", "₹999", "₹599 each for 10 or more"]);
    const sec = withIt.sections.find((x) => x.id === "piggy-bank");
    expect(sec?.text).toMatch(/₹999, or ₹599 each for 10 or more/);
    expect(sec?.text).toMatch(/plug at the bottom/);
  });
});

describe("name piggy bank wording (not a photo figurine)", async () => {
  const { productMetaDescription } = await import("@/lib/meta-text");
  const { isNameItem, isAccessory } = await import("@/lib/site-types");
  const piggy = product({ id: "piggy-bank", name: "Name Piggy Bank", sizes: [{ id: "standard", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 599 }] });
  it("is a name item, not a keychain, and its description says money box, not miniature", () => {
    expect(isNameItem(piggy)).toBe(true);
    expect(isAccessory(piggy)).toBe(false);
    expect(isNameItem(product({ id: "solo-figurine", name: "Solo figurine", sizes: [] }))).toBe(false);
    const d = productMetaDescription(piggy, "Bengaluru");
    expect(d).toMatch(/money box shaped like your child's name, ₹999, or ₹599 each for 10\+/);
    expect(d).not.toMatch(/miniature|photo/i);
  });
});
