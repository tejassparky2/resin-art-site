import { describe, expect, it } from "vitest";
import { GIFT_GUIDES } from "@/lib/gifts";
import { GIFTS_HUB_TITLE, giftsHubDescription, giftsHubFaqs, groupGuides } from "@/lib/gifts-hub";
import { guideProductLinks, homeSearchLinks, productSearchLinks } from "@/lib/search-links";

/** SEO + GEO plan, 7 Dec 2026: links worded the way people search, and the /gifts hub. */
const ACTIVE = ["solo-figurine", "couple-figurine", "pet-figurine", "custom-keychains"];
const sizes = (a: number) => [{ id: "13cm", label: "Small · 13 cm", priceInr: a }];
const LIVE = [
  { id: "solo-figurine", name: "Solo figurine", sizes: sizes(3499) },
  { id: "couple-figurine", name: "Couple figurine", sizes: sizes(5999) },
  { id: "pet-figurine", name: "Pet figurine", sizes: sizes(2499) },
  { id: "custom-keychains", name: "Custom Keychains", sizes: sizes(999) },
];

describe("search-worded links", () => {
  it("link only products that are in the catalog", () => {
    expect(productSearchLinks(ACTIVE).map((l) => l.href)).toEqual(["/products/solo-figurine", "/products/couple-figurine", "/products/pet-figurine", "/products/custom-keychains"]);
    expect(productSearchLinks([])).toEqual([]);
    expect(homeSearchLinks([]).every((l) => !l.href.startsWith("/products/"))).toBe(true);
    expect(guideProductLinks(["couple-figurine", "family-figurine"], ACTIVE)).toEqual([{ href: "/products/couple-figurine", label: "Couple 3D miniature: sizes and prices" }]);
  });

  it("name the couple product by its search, and never link one page twice", () => {
    expect(productSearchLinks(ACTIVE)).toContainEqual({ href: "/products/couple-figurine", label: "Couple 3D miniature" });
    const home = homeSearchLinks([...ACTIVE, "family-figurine", "religious-models"]);
    expect(new Set(home.map((l) => l.href)).size).toBe(home.length);
    expect(home[0]).toEqual({ href: "/3d-miniature-from-photo", label: "3D miniature from photo" });
    expect(home.map((l) => l.label)).toContain("3D miniature gifts");
  });
});

describe("gifts hub", () => {
  it("puts every guide in exactly one group", () => {
    const groups = groupGuides(GIFT_GUIDES);
    const slugs = groups.flatMap((g) => g.guides.map((x) => x.slug));
    expect(slugs.sort()).toEqual(GIFT_GUIDES.map((g) => g.slug).sort());
    expect(groups.map((g) => g.title)).toEqual(["Personalised miniature gifts by person", "3D miniature gifts by occasion"]);
    expect(groupGuides([{ slug: "diwali" }])).toEqual([{ title: "3D miniature gifts by occasion", guides: [{ slug: "diwali" }] }]);
  });

  it("keeps the title and description within search-result length, with the catalog price", () => {
    expect(GIFTS_HUB_TITLE.length).toBeLessThanOrEqual(48);
    const d = giftsHubDescription(LIVE);
    expect(d.length).toBeLessThanOrEqual(155);
    expect(d).toContain("3D miniature gifts");
    expect(d).toContain("₹3,499");
    expect(giftsHubDescription([])).not.toContain("₹");
  });

  it("answers from the catalog and the delivery settings, with no invented facts", () => {
    const faqs = giftsHubFaqs({ brand: "Yours 3D India", city: "Bengaluru", products: LIVE, window: { minDays: 7, maxDays: 10 } });
    const text = faqs.map((f) => f.answer).join(" ");
    expect(faqs[0].answer).toContain("A figure of one person starts at ₹3,499, a couple at ₹5,999 and a pet at ₹2,499.");
    expect(faqs[0].answer).toContain("keychains start at ₹999");
    expect(text).toContain("7–10 days");
    expect(text).toContain("PLA+");
    expect(text).not.toMatch(/resin|hand[- ]painted\b(?! )|full-colour|years|guarantee/i);
    const none = giftsHubFaqs({ brand: "Yours 3D India", city: "Bengaluru", products: [], window: null });
    expect(none.map((f) => f.answer).join(" ")).not.toMatch(/₹|undefined|null|\d+–\d+ days/);
  });
});
