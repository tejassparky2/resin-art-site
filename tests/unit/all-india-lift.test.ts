import { describe, expect, it } from "vitest";
import { arrivalWindow } from "@/lib/delivery";
import { buildingSection, customModelFaqs } from "@/lib/custom-model";
import { quoteTitle } from "@/lib/landing-meta";
import { productAliases } from "@/lib/product-aliases";
import { homeSearchLinks } from "@/lib/search-links";
import { DEFAULT_SETTINGS } from "@/lib/site-types";

/** All-India lift (14 Dec 2026): building models on the custom model page, links to the guides. */
const FACTS = { brand: "Yours3D", city: "Bengaluru", window: arrivalWindow(DEFAULT_SETTINGS) };

describe("custom model: building models", () => {
  it("says what we make, how quoting works and the finish, with no price and no invented examples", () => {
    const s = buildingSection(FACTS);
    const text = JSON.stringify(s);
    expect(s.title).toMatch(/buildings, houses and landmarks/);
    expect(text).toMatch(/quoted for its size and detail/);
    expect(text).toMatch(/multi-colour PLA\+ in Bengaluru/);
    expect(text).toMatch(/anywhere in India/);
    expect(text).not.toMatch(/₹|\bonline\b|we have made|customers|Lyme/i);
  });

  it("has building questions for FAQ markup, none with a price", () => {
    const faqs = customModelFaqs(FACTS);
    expect(faqs.length).toBeGreaterThanOrEqual(5);
    expect(faqs.map((f) => f.question)).toContain("Can you make a 3D model of my house or a building from photos?");
    expect(JSON.stringify(faqs)).not.toMatch(/₹/);
  });

  it("title and alternate names carry the building searches", () => {
    const title = quoteTitle({ id: "custom-model", name: "Custom 3D model" });
    expect(title).toBe("Custom 3D Model or Building: Get a Quote");
    expect(title.length).toBeLessThanOrEqual(43);
    expect(quoteTitle({ name: "Something" })).toBe("Something: Made to Order, Get a Quote");
    expect(productAliases("custom-model")).toEqual(expect.arrayContaining(["3D building model", "3D house model", "3D miniature model"]));
  });
});

describe("home links", () => {
  it("link the building model only when it is in the catalog, and the guides always", () => {
    expect(homeSearchLinks(["custom-model"]).map((l) => l.href)).toContain("/products/custom-model");
    expect(homeSearchLinks([]).map((l) => l.href)).not.toContain("/products/custom-model");
    expect(homeSearchLinks([]).map((l) => l.href)).toContain("/guides");
  });
});
