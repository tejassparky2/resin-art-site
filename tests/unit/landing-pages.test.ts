import { describe, expect, it } from "vitest";
import { arrivalWindow } from "@/lib/delivery";
import { GIFT_GUIDES, giftGuide } from "@/lib/gifts";
import { bobbleheadDescription, bobbleheadPriceRows, bobbleheadTitle, CAKE_TOPPER_TITLE, cakeTopperDescription, keychainFacts, keychainTitle, personPetFacts, petTitle, productPriceTitle } from "@/lib/landing-meta";
import { META_DESCRIPTION_MAX } from "@/lib/meta-text";
import { ownDatePlan } from "@/lib/occasions";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS, type Product } from "@/lib/site-types";
import { SPARKY_GIFT_GUIDES } from "@/lib/sparky-gifts";

/** Landing pages of the Dec 2026 plan (B3–B7): every price comes from the catalog passed in. */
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
// The live catalog's shape on 2 Dec 2026.
export const LIVE = [
  product({ id: "solo-figurine", name: "Solo figurine", sizes: sizes(3499, 4499, 5499) }),
  product({ id: "couple-figurine", name: "Couple figurine", sizes: sizes(5999, 6999, 7999) }),
  product({ id: "pet-figurine", name: "Pet figurine", sizes: sizes(2499, 3499, 4499) }),
  product({ id: "custom-model", name: "Custom 3D model", sizes: [{ id: "small", label: "Small", priceInr: null }] }),
  product({ id: "religious-models", name: "Religious Models", sizes: sizes(3499, 4499, 5499) }),
  product({ id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "std", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 599 }] }),
];
/** The same catalog after the owner changes prices: copy must follow, so nothing can be hard-coded. */
export const REPRICED = LIVE.map((p) => ({
  ...p,
  sizes: p.sizes.map((s) => ({ ...s, priceInr: s.priceInr ? s.priceInr + 111 : s.priceInr, ...("bulkPriceInr" in s && s.bulkPriceInr ? { bulkPriceInr: s.bulkPriceInr + 11 } : {}) })),
}));

describe("/cake-topper", () => {
  it("has the wedding and engagement title, about 50 characters", () => {
    expect(CAKE_TOPPER_TITLE).toBe("Wedding & Engagement Cake Topper from Photo");
    expect(CAKE_TOPPER_TITLE.length).toBeLessThanOrEqual(60);
  });

  it("reads the couple price from the catalog", () => {
    expect(cakeTopperDescription(LIVE, "Bengaluru")).toContain("from ₹5,999");
    expect(cakeTopperDescription(REPRICED, "Bengaluru")).toContain("from ₹6,110");
    expect(cakeTopperDescription(LIVE, "Bengaluru").length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  });

  it("names no price when the catalog has none", () => {
    expect(cakeTopperDescription([], "Bengaluru")).not.toMatch(/₹/);
  });

  it("'need it by a date' uses the delivery settings: 10 days plus 2 to approve", () => {
    const now = new Date("2026-12-02T06:00:00Z");
    const plan = ownDatePlan(arrivalWindow(DEFAULT_SETTINGS, now), now)!;
    expect(plan.daysAhead).toBe(12);
    expect(plan.safeFrom.toISOString().slice(0, 10)).toBe("2026-12-14");
    expect(ownDatePlan(null)).toBeNull();
  });

  it("is linked from the wedding, anniversary and couples guides", () => {
    for (const slug of ["wedding", "anniversary", "for-couples"]) {
      expect(giftGuide(slug)!.callouts?.some((c) => c.href === "/cake-topper"), slug).toBe(true);
    }
  });
});

describe("/gifts/engagement", () => {
  const guide = giftGuide("engagement")!;

  it("exists, sells the couple figurine and links to the cake topper page", () => {
    expect(guide.name).toBe("Engagement gifts");
    expect(guide.products).toEqual(["couple-figurine"]);
    expect(guide.callouts?.[0].href).toBe("/cake-topper");
    expect(guide.metaTitle).toMatch(/Engagement Gift for Couple/);
    expect(guide.metaTitle.length).toBeLessThanOrEqual(60);
    expect(guide.metaDescription.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  });

  it("states no price, size or delivery days in its own words (the page fills those in live)", () => {
    const text = JSON.stringify(guide);
    expect(text).not.toMatch(/₹|\d+\s?cm|\d+\s?days/);
  });

  it("is absent from the Sparky3D Craft Co guides", () => {
    expect(SPARKY_GIFT_GUIDES.some((g) => g.slug === "engagement")).toBe(false);
  });
});

describe("keychains: 2.5D and full 3D", () => {
  const keychains = LIVE.find((p) => p.id === "custom-keychains")!;

  it("title names both kinds with the catalog price", () => {
    expect(keychainTitle(LIVE)).toBe("Photo Keychains: 2.5D from ₹999 & Full 3D");
    expect(keychainTitle(REPRICED)).toBe("Photo Keychains: 2.5D from ₹1,110 & Full 3D");
    expect(keychainTitle([])).toBe("Photo Keychains: 2.5D & Full 3D");
    expect(productPriceTitle(keychains, LIVE)).toBe(keychainTitle(LIVE));
    expect(keychainTitle(LIVE).length).toBeLessThanOrEqual(60);
  });

  it("2.5D price and bulk price come from the catalog", () => {
    expect(keychainFacts(LIVE)).toMatchObject({ flatEach: 999, bulkEach: 599, bulkMinQty: 10 });
    expect(keychainFacts(REPRICED)).toMatchObject({ flatEach: 1110, bulkEach: 610, bulkMinQty: 10 });
  });

  it("full 3D is the matching figurine's Small price, as the studio order card prices it", () => {
    expect(keychainFacts(LIVE)).toMatchObject({ full3dSolo: 3499, full3dCouple: 5999 });
    expect(keychainFacts(REPRICED)).toMatchObject({ full3dSolo: 3610, full3dCouple: 6110 });
  });

  it("shows no bulk price when the catalog has none, and no full 3D price without the figurine", () => {
    const noBulk = LIVE.map((p) => (p.id === "custom-keychains" ? { ...p, sizes: [{ id: "std", label: "Standard", priceInr: 999 }] } : p));
    expect(keychainFacts(noBulk)).toMatchObject({ flatEach: 999, bulkEach: null, bulkMinQty: null });
    expect(keychainFacts([keychains])).toMatchObject({ full3dSolo: null, full3dCouple: null });
    expect(keychainFacts([])).toEqual({ flatEach: null, bulkEach: null, bulkMinQty: null, full3dSolo: null, full3dCouple: null });
  });

  it("is linked from the Christmas guide; the birthday guide links the return-gifts page (bulk plan, 3 Dec 2026)", () => {
    expect(giftGuide("christmas")!.callouts?.some((c) => c.href === "/products/custom-keychains")).toBe(true);
    expect(giftGuide("birthday")!.callouts?.some((c) => c.href === "/3d-printed-return-gifts")).toBe(true);
  });
});

describe("/custom-bobblehead", () => {
  it("title is about 50 characters and carries the solo price from the catalog", () => {
    expect(bobbleheadTitle(LIVE)).toBe("Custom Bobblehead India, from ₹3,499");
    expect(bobbleheadTitle(REPRICED)).toBe("Custom Bobblehead India, from ₹3,610");
    expect(bobbleheadTitle([])).toBe("Custom Bobblehead India");
    expect(bobbleheadTitle(LIVE).length).toBeLessThanOrEqual(55);
  });

  it("description has the price, the free preview and the delivery days from the settings", () => {
    const window = arrivalWindow(DEFAULT_SETTINGS);
    const d = bobbleheadDescription(LIVE, "Bengaluru", window);
    expect(d).toContain("from ₹3,499");
    expect(d).toContain("Free design preview.");
    expect(d).toContain("in 7–10 days");
    expect(d.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    expect(bobbleheadDescription(LIVE, "Bengaluru", null)).not.toMatch(/days/);
  });

  it("price table: every size, solo and couple, from the catalog", () => {
    expect(bobbleheadPriceRows(LIVE)).toEqual([
      { label: "Small · 13 cm", solo: 3499, couple: 5999 },
      { label: "Standard · 15 cm", solo: 4499, couple: 6999 },
      { label: "Large · 18 cm", solo: 5499, couple: 7999 },
    ]);
    expect(bobbleheadPriceRows(REPRICED)[0]).toEqual({ label: "Small · 13 cm", solo: 3610, couple: 6110 });
    expect(bobbleheadPriceRows(LIVE.filter((p) => p.id !== "couple-figurine"))[0]).toEqual({ label: "Small · 13 cm", solo: 3499, couple: null });
    expect(bobbleheadPriceRows([])).toEqual([]);
  });

  it("is linked from the birthday and farewell guides", () => {
    for (const slug of ["birthday", "retirement-farewell"]) {
      expect(giftGuide(slug)!.callouts?.some((c) => c.href === "/custom-bobblehead"), slug).toBe(true);
    }
  });
});

describe("pets", () => {
  it("pet product title carries the pet figurine's own catalog price", () => {
    const pet = LIVE.find((p) => p.id === "pet-figurine")!;
    expect(petTitle(pet)).toBe("Pet Figurine from Photo, from ₹2,499");
    expect(productPriceTitle(REPRICED.find((p) => p.id === "pet-figurine")!, REPRICED)).toBe("Pet Figurine from Photo, from ₹2,610");
    expect(petTitle(pet).length).toBeLessThanOrEqual(60);
  });

  it("leaves a person + pet catalog product (the sample catalog) and other products on their own titles", () => {
    const samplePet = product({ id: "pet-figurine", name: "Person + pet", sizes: sizes(5499, 6499, 7499) });
    expect(productPriceTitle(samplePet, [samplePet])).toBeNull();
    expect(productPriceTitle(LIVE[0], LIVE)).toBeNull();
  });

  it("person + pet and extra-pet prices come from the price list", () => {
    const facts = personPetFacts(DEFAULT_PRICE_LIST)!;
    expect(facts.sizes.map((z) => z.priceInr)).toEqual([5499, 6499, 7499, 8499]);
    expect(facts.extraPet).toBe(2000);
    expect(facts.twoPetsFrom).toBe(7499);
    expect(facts.maxPets).toBe(4);
    // The owner edits the list in Admin → Products → Price list: the page follows.
    const edited = personPetFacts({ ...DEFAULT_PRICE_LIST, personPlusBase: 5999, personPlusSizeStep: 500, extraPet: 1500 })!;
    expect(edited.sizes.map((z) => z.priceInr)).toEqual([5999, 6499, 6999, 7499]);
    expect(edited.extraPet).toBe(1500);
    expect(edited.twoPetsFrom).toBe(7499);
  });

  it("the pet guide asks for the extra sections", () => {
    expect(giftGuide("pet-miniature")!.extras).toBe("pet");
  });
});

describe("gift guides stay unique", () => {
  it("has one guide per slug", () => {
    const slugs = GIFT_GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
