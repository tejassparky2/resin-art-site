import { afterEach, describe, expect, it } from "vitest";
import { localAnswer, priceAnswer, vehicleAnswer } from "@/lib/answer-blocks";
import { GIFT_GUIDES, giftGuide } from "@/lib/gifts";
import { personVehicleFacts, VEHICLE_TITLE, vehicleDescription } from "@/lib/landing-meta";
import { META_DESCRIPTION_MAX, variantDescription } from "@/lib/meta-text";
import { shoppingTitle } from "@/lib/shopping-title";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS, entryPrices, figurineFrom, figurineRange, lowestFigurinePrice, type Product } from "@/lib/site-types";
import { productLd } from "@/lib/structured-data";
import { sparkyNoindex, sparkyOldLink } from "@/lib/theme";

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
  imageUrl: "/api/files/11111111-1111-4111-8111-111111111111",
  images: [],
  aiNotes: "",
  active: true,
  sortOrder: 0,
  ...p,
});

const LIVE_WITH_PIGGY: Product[] = [
  product({ id: "solo-figurine", name: "Solo figurine", description: "Line one.\nLine two.", sizes: sizes(3499, 4499, 5499) }),
  product({ id: "couple-figurine", name: "Couple figurine", sizes: sizes(5999, 6999, 7999) }),
  product({ id: "family-figurine", name: "Family figurine", sizes: sizes(7499, 8499, 9499) }),
  product({ id: "pet-figurine", name: "Pet figurine", sizes: sizes(2499, 3499, 4499) }),
  product({ id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "standard", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 599 }] }),
  product({ id: "piggy-bank", name: "Name Piggy Bank", sizes: [{ id: "standard", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 599 }] }),
];

describe("₹999 Name Piggy Bank never leaks into figurine pricing", () => {
  it("excludes piggy-bank from lowestFigurinePrice, figurineRange, figurineFrom and ShortAnswers", () => {
    expect(lowestFigurinePrice(LIVE_WITH_PIGGY)).toBe(2499);
    expect(figurineRange(LIVE_WITH_PIGGY)).toEqual({ min: 2499, max: 9499 });
    expect(figurineFrom(LIVE_WITH_PIGGY)).toBe(3499);
    expect(entryPrices(LIVE_WITH_PIGGY)).toEqual({ person: 3499, pet: 2499 });

    const onlyPiggyAndPet = LIVE_WITH_PIGGY.filter((p) => p.id === "piggy-bank" || p.id === "pet-figurine");
    expect(figurineFrom(onlyPiggyAndPet)).toBe(2499);

    const priceAns = priceAnswer({ brand: "Yours 3D India", city: "Bengaluru", products: LIVE_WITH_PIGGY, window: { minDays: 7, maxDays: 10 } });
    expect(priceAns.answer).toContain("₹2,499 to ₹9,499");
    expect(priceAns.answer).not.toContain("₹999");

    const localAns = localAnswer({ brand: "Yours 3D India", city: "Bengaluru", cityName: "Bangalore", products: LIVE_WITH_PIGGY, window: { minDays: 7, maxDays: 10 } });
    expect(localAns.answer).toContain("₹2,499 to ₹9,499");
    expect(localAns.answer).not.toContain("₹999");
  });
});

describe("Product structured data and shopping titles (Yours3D only)", () => {
  const opts = { reviews: [], rating: { average: 0, count: 0 }, refundPolicyPublished: true };
  const settings = { ...DEFAULT_SETTINGS, city: "Bangalore" };

  it("variant Offer.url includes ?size=<id> and product description collapses newlines", () => {
    const ld = productLd(LIVE_WITH_PIGGY[0], settings, opts) as unknown as {
      description: string;
      hasVariant: { offers: { url: string } }[];
    };
    expect(ld.description).not.toMatch(/[\r\n]/);
    expect(ld.hasVariant.map((v) => v.offers.url)).toEqual([
      expect.stringMatching(/\/products\/solo-figurine\?size=13cm$/),
      expect.stringMatching(/\/products\/solo-figurine\?size=15cm$/),
      expect.stringMatching(/\/products\/solo-figurine\?size=18cm$/),
    ]);
  });

  it("Sparky3D keeps bare Offer.url without ?size=", () => {
    process.env.SITE_THEME = "sparky";
    const ld = productLd(LIVE_WITH_PIGGY[0], settings, opts) as unknown as {
      hasVariant: { offers: { url: string } }[];
    };
    expect(ld.hasVariant[0].offers.url).toMatch(/\/products\/solo-figurine$/);
  });

  it("Name Piggy Bank variantDescription and shoppingTitle never say 'from your photo' or 'base'", () => {
    const piggy = LIVE_WITH_PIGGY.find((p) => p.id === "piggy-bank")!;
    expect(shoppingTitle(piggy, "Small", 1)).not.toMatch(/photo|miniature/i);
    expect(variantDescription(piggy, "Small", "Bangalore")).toMatch(/money box/i);
    expect(variantDescription(piggy, "Small", "Bangalore")).not.toMatch(/photo|base/i);
  });
});

describe("Gift guide accuracy and cannibalization fixes", () => {
  it("pet-miniature FAQ no longer contradicts fixed catalog pricing", () => {
    const pet = giftGuide("pet-miniature")!;
    expect(pet.h1).toMatch(/^Pet miniature from photo:/);
    expect(JSON.stringify(pet.faqs)).not.toMatch(/confirm the size and price with you/i);
  });

  it("christmas and for-parents point 3+ people to family-figurine instead of quote-only", () => {
    for (const slug of ["christmas", "for-parents"]) {
      const g = giftGuide(slug)!;
      expect(g.products).toContain("family-figurine");
      expect(JSON.stringify(g)).toMatch(/family figurine/i);
    }
  });

  it("for-couples links directly to /products/couple-figurine alongside cake-topper; husband/wife carry style callouts", () => {
    expect(giftGuide("for-couples")!.callouts?.map((c) => c.href)).toEqual(
      expect.arrayContaining(["/products/couple-figurine", "/cake-topper"]),
    );
    expect(giftGuide("for-husband")!.callouts?.some((c) => c.href === "/custom-bobblehead")).toBe(true);
    expect(giftGuide("for-wife")!.callouts?.some((c) => c.href === "/cake-topper")).toBe(true);
  });

  it("no hard-coded rupee prices appear anywhere in GIFT_GUIDES", () => {
    expect(JSON.stringify(GIFT_GUIDES)).not.toContain("₹");
  });
});

describe("/3d-miniature-with-bike-or-car (Yours3D only)", () => {
  it("title fits within 43 chars and description follows live priceList", () => {
    expect(VEHICLE_TITLE.length).toBeLessThanOrEqual(43);
    const d = vehicleDescription(DEFAULT_PRICE_LIST, "Bengaluru", { minDays: 7, maxDays: 10 });
    expect(d).toContain("from ₹5,999");
    expect(d.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);

    const edited = { ...DEFAULT_PRICE_LIST, personVehicleBase: 6199, personVehicleSizeStep: 500 };
    expect(personVehicleFacts(edited)!.sizes.map((z) => z.priceInr)).toEqual([6199, 6699, 7199, 7699]);
    expect(vehicleDescription(edited, "Bengaluru", null)).toContain("from ₹6,199");
    expect(vehicleAnswer({ brand: "Yours 3D India", city: "Bengaluru", products: LIVE_WITH_PIGGY, window: { minDays: 7, maxDays: 10 } }, edited).answer).toContain("₹6,199");
  });

  it("is linked from husband and boyfriend guides, and hidden/redirected on Sparky3D", () => {
    expect(giftGuide("for-husband")!.callouts?.some((c) => c.href === "/3d-miniature-with-bike-or-car")).toBe(true);
    expect(giftGuide("for-boyfriend")!.callouts?.some((c) => c.href === "/3d-miniature-with-bike-or-car")).toBe(true);
    expect(sparkyNoindex("/3d-miniature-with-bike-or-car")).toBe(false);
    expect(sparkyOldLink("/3d-miniature-with-bike-or-car")).toBeNull();

    process.env.SITE_THEME = "sparky";
    expect(sparkyNoindex("/3d-miniature-with-bike-or-car")).toBe(true);
    expect(sparkyOldLink("/3d-miniature-with-bike-or-car")).toBe("/products");
  });
});
