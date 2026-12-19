import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import type { AgentContext } from "@/lib/ai/context";
import { buildInstructions, GYM_TRAVEL_PROPS_LINE } from "@/lib/ai/prompt";
import { gymAnswer, travelAnswer, wordCount } from "@/lib/answer-blocks";
import { arrivalWindow } from "@/lib/delivery";
import { figurineSizeRows, gymBulkText, gymContent, travelContent } from "@/lib/fitness-travel";
import { fillCatalogPrices, fillGuidePrices, GIFT_GUIDES, giftGuide } from "@/lib/gifts";
import { GYM_PATH, GYM_TITLE, gymDescription, TRAVEL_PATH, TRAVEL_TITLE, travelDescription } from "@/lib/landing-meta";
import { META_DESCRIPTION_MAX } from "@/lib/meta-text";
import { PAGE_UPDATED } from "@/lib/page-dates";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS, type PriceList, type Product } from "@/lib/site-types";
import { sparkyNoindex, sparkyOldLink } from "@/lib/theme";

/**
 * New Year plan, part A (owner approved 8 Dec 2026): the gym and fitness mini-me
 * page, the travel and honeymoon figurine page, the New Year and Valentine's
 * guide upgrades and the studio quick-starts. Prices here are odd dummy values,
 * so a price typed into the copy shows up as a failure.
 */
const sizes = (a: number, b: number, c: number, d: number) => [
  { id: "13cm", label: "Small · 13 cm", priceInr: a },
  { id: "15cm", label: "Standard · 15 cm", priceInr: b },
  { id: "18cm", label: "Large · 18 cm", priceInr: c },
  { id: "20cm", label: "XL · 20 cm", priceInr: d },
];
const product = (p: Pick<Product, "id" | "name" | "sizes">): Product => ({ tagline: "", description: "", imageUrl: null, images: [], aiNotes: "", active: true, sortOrder: 0, ...p });
const CATALOG: Product[] = [
  product({ id: "solo-figurine", name: "Solo figurine", sizes: sizes(3111, 4111, 5111, 6111) }),
  product({ id: "couple-figurine", name: "Couple figurine", sizes: sizes(5222, 6222, 7222, 8222) }),
  product({ id: "family-figurine", name: "Family figurine", sizes: sizes(7333, 8333, 9333, 10333) }),
  product({ id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "std", label: "Standard", priceInr: 955, bulkMinQty: 10, bulkPriceInr: 577 }] }),
];
const PRICES: PriceList = { ...DEFAULT_PRICE_LIST, corporateEach: 2444, corporateMinQty: 12 };
const WINDOW = arrivalWindow(DEFAULT_SETTINGS, new Date("2026-12-08T06:00:00Z"));
const FACTS = { brand: "Yours 3D India", city: "Bengaluru", products: CATALOG, priceList: PRICES, window: WINDOW };
const ALLOWED_PRICES = new Set(["₹3,111", "₹4,111", "₹5,111", "₹6,111", "₹5,222", "₹6,222", "₹7,222", "₹8,222", "₹7,333", "₹955", "₹2,444"]);

/** Words the owner's rules forbid on these pages (no "online", no invoices, no studios, brands, characters or gym chains). */
const BANNED = [
  /\bonline\b/i,
  /gst invoice/i,
  /\bpixar\b/i,
  /dreamworks/i,
  /\bfunko\b/i,
  /\bdisney\b/i,
  /\bmarvel\b/i,
  /gold'?s gym/i,
  /cult\.?fit/i,
  /anytime fitness/i,
  /\bnike\b|\badidas\b|\bpuma\b|decathlon/i,
  /\d+\+? (happy )?customers/i,
  /\breviews?\b/i,
  /same[- ]day/i,
];
const withBrand = (t: string) => `${t} · Yours 3D India`;
const prices = (s: string) => s.match(/₹\d[\d,]*\d/g) ?? [];

afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("/gym-fitness-figurine and /travel-figurine: titles and descriptions", () => {
  it("titles are 60 characters or fewer with the brand, and use the search words", () => {
    for (const t of [GYM_TITLE, TRAVEL_TITLE]) {
      expect(t.length, t).toBeLessThanOrEqual(43);
      expect(withBrand(t).length, t).toBeLessThanOrEqual(60);
      expect(t).toMatch(/figurine/i);
    }
    expect(GYM_TITLE).toMatch(/mini-me/i);
    expect(TRAVEL_TITLE).toMatch(/honeymoon/i);
    expect(GYM_PATH).toBe("/gym-fitness-figurine");
    expect(TRAVEL_PATH).toBe("/travel-figurine");
  });

  it("descriptions carry the live catalog price and fit 155 characters", () => {
    const gym = gymDescription(CATALOG, "Bengaluru", WINDOW);
    const travel = travelDescription(CATALOG, "Bengaluru", WINDOW);
    expect(gym).toContain("from ₹3,111");
    expect(travel).toContain("couples from ₹5,222");
    for (const d of [gym, travel]) {
      expect(d.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
      expect(d).toMatch(/India/);
      for (const re of BANNED) expect(d).not.toMatch(re);
    }
    // No catalog price: the words leave it out rather than invent one.
    expect(gymDescription([], "Bengaluru", null)).not.toContain("₹");
    expect(travelDescription([], "Bengaluru", null)).not.toContain("₹");
  });
});

describe("gym and travel page words: facts only, live prices", () => {
  const gym = gymContent(FACTS);
  const travel = travelContent(FACTS);
  const all = (c: typeof gym) => JSON.stringify(c);

  it("every price on the pages comes from the catalog or the price list", () => {
    for (const c of [gym, travel]) for (const p of prices(all(c))) expect(ALLOWED_PRICES.has(p), p).toBe(true);
    expect(prices(gymBulkText(FACTS)).every((p) => ALLOWED_PRICES.has(p))).toBe(true);
    // A repriced catalog moves every figure with it.
    const repriced = gymContent({ ...FACTS, products: [product({ id: "solo-figurine", name: "Solo figurine", sizes: sizes(3999, 4999, 5999, 6999) })] });
    expect(all(repriced)).toContain("₹3,999");
    expect(all(repriced)).not.toContain("₹3,111");
  });

  it("follows the owner's rules: no banned words, Bengaluru only as where it's made", () => {
    for (const c of [gym, travel]) {
      const text = all(c);
      for (const re of BANNED) expect(text, String(re)).not.toMatch(re);
      expect(text).toContain("Made in Bengaluru");
      expect(text).toMatch(/anywhere in India/);
      expect(text).toMatch(/multi-colour 3D print(ed)? in PLA\+|multi-colour PLA\+/);
      expect(text).toMatch(/no paint/);
      expect(text).toMatch(/free design preview/i);
      expect(text).toMatch(/full payment|pay in full/);
      expect(text).toMatch(/free black base/);
    }
  });

  it("gym page: gym clothes and props, the resolution gift, before-and-after pair, trainer and partner, bulk for gyms", () => {
    const text = all(gym);
    expect(text).toMatch(/dumbbell/);
    expect(text).toMatch(/kettlebell/);
    expect(text).toMatch(/yoga mat/);
    expect(text).toMatch(/flex/);
    expect(text).toMatch(/New Year resolution/);
    expect(text).toMatch(/before and after/i);
    expect(text).toMatch(/two figurines/);
    expect(text).toMatch(/trainer/);
    expect(text).toMatch(/gym partner/);
    expect(text).toContain("₹2,444 each for 12 or more");
    expect(text).toContain("40 or more pieces: about 18–20 days");
    expect(gymBulkText(FACTS)).toContain("₹2,444 each for 12 or more");
    expect(gymBulkText(FACTS)).toContain("Up to 39 figurines");
    // The price question lists all four sizes with the solo prices.
    const price = gym.faqs.find((f) => f.question.startsWith("How much"))!;
    expect(price.answer).toContain("₹3,111 for 13 cm (5.1 in)");
    expect(price.answer).toContain("₹6,111 for 20 cm (7.9 in)");
    // Alternate names (owner rule).
    for (const name of [/mini-me/, /figurine/, /statue/, /bobblehead/]) expect(text).toMatch(name);
  });

  it("travel page: couple, solo or family, suitcase and backdrop, honeymoon, luggage-tag keychain", () => {
    const text = all(travel);
    for (const w of [/couple/, /solo/, /family/, /suitcase/, /backpack/, /beach/, /mountain/, /honeymoon/i, /first trip/i, /family holiday/i, /luggage tag/]) expect(text).toMatch(w);
    expect(text).toContain("₹955");
    expect(travel.summary).toContain("A couple starts at ₹5,222, one person at ₹3,111 and a family at ₹7,333.");
    for (const name of [/mini-me/, /figurine/]) expect(text).toMatch(name);
  });

  it("both pages mention every size, including the new 20 cm XL", () => {
    for (const c of [gym, travel]) {
      const text = all(c);
      for (const cm of ["13", "15", "18", "20"]) expect(text, cm).toContain(cm);
      expect(text).toMatch(/XL \(20 cm/);
    }
    expect(figurineSizeRows(CATALOG).map((r) => r.label)).toEqual(["Small · 13 cm", "Standard · 15 cm", "Large · 18 cm", "XL · 20 cm"]);
  });

  it("a question whose price is missing is left out, never half-filled", () => {
    const empty = gymContent({ ...FACTS, products: [] });
    expect(empty.faqs.some((f) => f.question.startsWith("How much"))).toBe(false);
    expect(JSON.stringify(empty)).not.toMatch(/₹(?!2,444)/);
    const noTravelPrices = travelContent({ ...FACTS, products: [] });
    expect(noTravelPrices.faqs.some((f) => f.question.startsWith("How much"))).toBe(false);
  });
});

describe("gym and travel short answers", () => {
  const f = { brand: "Yours 3D India", city: "Bengaluru", products: CATALOG, window: WINDOW };

  it("run 130–170 words with live prices and the owner's facts", () => {
    for (const a of [gymAnswer(f), travelAnswer(f)]) {
      const words = wordCount(a.answer);
      expect(words, a.question).toBeGreaterThanOrEqual(130);
      expect(words, a.question).toBeLessThanOrEqual(170);
      expect(a.answer).toContain("Yours 3D India");
      expect(a.answer).toMatch(/free delivery anywhere in India/);
      expect(a.answer).toMatch(/20 cm/);
      for (const re of BANNED) expect(a.answer).not.toMatch(re);
      for (const p of prices(a.answer)) expect(ALLOWED_PRICES.has(p), p).toBe(true);
    }
    expect(gymAnswer(f).answer).toContain("from ₹3,111");
    expect(travelAnswer(f).answer).toContain("A couple starts at ₹5,222 and one person at ₹3,111.");
  });
});

describe("Sparky3D Craft Co gets none of it", () => {
  it("both pages are left out of the Sparky sitemap and llms.txt and redirected there", () => {
    for (const path of [GYM_PATH, TRAVEL_PATH]) {
      expect(sparkyNoindex(path)).toBe(false);
      expect(sparkyOldLink(path)).toBeNull();
    }
    process.env.SITE_THEME = "sparky";
    for (const path of [GYM_PATH, TRAVEL_PATH]) {
      expect(sparkyNoindex(path)).toBe(true);
      expect(sparkyOldLink(path)).toBe("/products");
    }
  });
});

describe("New Year and Valentine's guides", () => {
  const newYear = giftGuide("new-year")!;
  const valentines = giftGuide("valentines")!;

  it("New Year links to both new pages, with gym and travel ideas, the 20 cm size and new questions", () => {
    expect(newYear.callouts?.map((c) => c.href)).toEqual(expect.arrayContaining([GYM_PATH, TRAVEL_PATH, "/corporate-gifts"]));
    const text = JSON.stringify(newYear);
    expect(text).toMatch(/gym clothes/);
    expect(text).toMatch(/holiday or honeymoon photo/);
    expect(text).toMatch(/XL \(20 cm\)/);
    const q = newYear.faqs.map((f) => f.question);
    expect(q).toContain("Can it be in my gym clothes?");
    expect(q).toContain("Can you make it from our holiday photo?");
    expect(q).toContain("Which size should I choose?");
  });

  it("Valentine's keeps its four 'for him / for her' cards and adds the trip page, couple ideas, 20 cm and new questions", () => {
    expect(valentines.callouts?.map((c) => c.href)).toEqual(["/gifts/for-boyfriend", "/gifts/for-girlfriend", "/gifts/for-husband", "/gifts/for-wife"]);
    expect(valentines.moreCallouts?.map((c) => c.href)).toEqual([TRAVEL_PATH, "/products/couple-figurine"]);
    const text = JSON.stringify(valentines);
    expect(text).toMatch(/honeymoon/i);
    expect(text).toMatch(/XL \(20 cm/);
    const q = valentines.faqs.map((f) => f.question);
    expect(q).toContain("Can you make it from our honeymoon or trip photo?");
    expect(q).toContain("Which size is best for a couple?");
  });

  it("both keep the computed order-by date: an occasion, and no typed date or price", () => {
    expect(newYear.occasion).toBe("new-year");
    expect(valentines.occasion).toBe("valentines");
    for (const g of [newYear, valentines]) {
      const text = JSON.stringify(g);
      expect(text).not.toMatch(/₹|Rs\.?\s?\d/);
      expect(text).not.toMatch(/\b\d{1,2} (Dec|Jan|Feb)\b/);
      expect(text).not.toMatch(/order by (mon|tue|wed|thu|fri|sat|sun)/i);
      for (const re of BANNED) expect(text, String(re)).not.toMatch(re);
    }
    // Live prices still fill in, with nothing left half-done.
    const filled = fillCatalogPrices(fillGuidePrices(newYear, PRICES), CATALOG);
    expect(JSON.stringify(filled)).not.toMatch(/\{from:|\{corporatePrice\}/);
    expect(JSON.stringify(filled)).toContain("₹2,444 each for 12 or more");
  });

  it("every callout points at a page that exists", () => {
    const pages = new Set([...GIFT_GUIDES.map((g) => `/gifts/${g.slug}`), GYM_PATH, TRAVEL_PATH, "/corporate-gifts", "/products/couple-figurine", "/products/custom-keychains"]);
    for (const g of [newYear, valentines]) for (const c of [...(g.callouts ?? []), ...(g.moreCallouts ?? [])]) expect(pages.has(c.href), c.href).toBe(true);
  });

  it("the changed pages carry the day their words changed", () => {
    for (const p of [GYM_PATH, TRAVEL_PATH, "/gifts/new-year"]) expect(PAGE_UPDATED[p], p).toBe("2026-12-08");
    expect(PAGE_UPDATED["/gifts/valentines"]).toBe("2026-12-19"); // couple-doll wording added 19 Dec
    expect(PAGE_UPDATED["/gifts"]).toBe("2026-12-18"); // real prints on the hub (all-India lift was 14 Dec)
  });
});

describe("links, sitemap and llms.txt (source)", () => {
  it("the sitemap and llms.txt list both pages, Yours3D only", () => {
    expect(src("app/sitemap.ts")).toMatch(/GYM_PATH[\s\S]*TRAVEL_PATH/);
    const llms = src("app/llms.txt/route.ts");
    expect(llms).toContain("${GYM_PATH}");
    expect(llms).toContain("${TRAVEL_PATH}");
  });

  it("the gifts hub, footer and home gift finder link to both pages", () => {
    for (const file of ["app/(site)/gifts/page.tsx", "components/site/footer.tsx", "components/site/gift-finder.tsx"]) {
      expect(src(file), file).toContain('"/gym-fitness-figurine"');
      expect(src(file), file).toContain('"/travel-figurine"');
    }
  });

  it("the IndexNow list holds the new and changed pages", () => {
    const lines = src("scripts/indexnow-urls.txt").split(/\r?\n/);
    for (const p of [GYM_PATH, TRAVEL_PATH, "/gifts/new-year", "/gifts/valentines", "/gifts"]) expect(lines).toContain(p);
  });

  it("no AI pictures: the pages only show real showcase prints, with a note for the owner's future photos", () => {
    for (const file of ["app/(site)/gym-fitness-figurine/page.tsx", "app/(site)/travel-figurine/page.tsx"]) {
      const code = src(file);
      expect(code).toContain("fullShowcaseSets()");
      expect(code).toMatch(/TODO\(owner\)/);
      expect(code).not.toMatch(/\.(png|jpe?g|webp)"/);
    }
  });
});

describe("studio quick-starts and the props line", () => {
  const ctx = (): AgentContext => ({
    sessionId: "s1",
    customerWhatsapp: "919876543210",
    images: [],
    imageOps: { previews: 0, edits: 0, total: 0 },
    summary: { imageCount: 0 },
    products: CATALOG,
    settings: { ...DEFAULT_SETTINGS },
    policies: [],
    origin: "https://example.com",
  });

  it("the welcome screen has 'Gym mini-me' and 'Trip memory' in the customer's voice, Yours3D only", () => {
    const code = src("components/studio/welcome.tsx");
    expect(code).toMatch(/label: "Gym mini-me", text: "I'd like a mini-me of me in my gym clothes/);
    expect(code).toMatch(/label: "Trip memory", text: "I'd like a figurine of us from our holiday photo/);
    expect(src("lib/studio-page.ts")).toContain("quickStarts: !isSparky()");
  });

  it("the assistant knows gym and travel props are free and still printable, Yours3D only", () => {
    expect(GYM_TRAVEL_PROPS_LINE).toMatch(/dumbbell, kettlebell, yoga mat, gym bag/);
    expect(GYM_TRAVEL_PROPS_LINE).toMatch(/suitcase, backpack, sunglasses/);
    expect(GYM_TRAVEL_PROPS_LINE).toMatch(/kept small/);
    expect(GYM_TRAVEL_PROPS_LINE).toMatch(/solid colours, no text or logos/);
    expect(buildInstructions(ctx())).toContain(GYM_TRAVEL_PROPS_LINE);
    process.env.SITE_THEME = "sparky";
    expect(buildInstructions(ctx())).not.toContain(GYM_TRAVEL_PROPS_LINE);
  });
});

function src(p: string) {
  return readFileSync(p, "utf8");
}
