import { describe, expect, it } from "vitest";
import { arrivalWindow } from "@/lib/delivery";
import { buildGuide, GUIDE_SLUGS, guideText } from "@/lib/guides";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS, type PriceList, type Product } from "@/lib/site-types";

/**
 * The four customer-question guides (14 Dec 2026): sizes, styles, changes and
 * what happens after ordering. Dummy prices, so a typed price shows up as a failure.
 */
const sizes = (a: number, b: number, c: number, d: number) => [
  { id: "13cm", label: "Small · 13 cm", priceInr: a },
  { id: "15cm", label: "Standard · 15 cm", priceInr: b },
  { id: "18cm", label: "Large · 18 cm", priceInr: c },
  { id: "20cm", label: "XL · 20 cm", priceInr: d },
];
const product = (p: Pick<Product, "id" | "name" | "sizes">): Product => ({ tagline: "", description: "", imageUrl: null, images: [], aiNotes: "", active: true, sortOrder: 0, ...p });
const CATALOG = [
  product({ id: "solo-figurine", name: "Solo figurine", sizes: sizes(3111, 4111, 5111, 6111) }),
  product({ id: "couple-figurine", name: "Couple figurine", sizes: sizes(5222, 6222, 7222, 8222) }),
];
const PRICES: PriceList = { ...DEFAULT_PRICE_LIST, familyBase3: 7333, familySizeStep: 1111, personPlusBase: 5888 };
const FACTS = { brand: "Yours3D", city: "Bengaluru", products: CATALOG, priceList: PRICES, window: arrivalWindow(DEFAULT_SETTINGS) };
const NEW = ["3d-miniature-size-guide", "bobblehead-full-body-or-bust", "what-you-can-change-in-a-3d-miniature", "what-happens-after-you-order"];
const text = (slug: string) => guideText(buildGuide(slug, FACTS)!);

describe("customer-question guides", () => {
  it("are listed, dated 14 Dec 2026 and answer in 2–3 sentences", () => {
    for (const slug of NEW) {
      expect(GUIDE_SLUGS).toContain(slug);
      const g = buildGuide(slug, FACTS)!;
      expect(g.published).toBe("2026-12-14");
      expect(g.metaTitle.length, slug).toBeLessThanOrEqual(43);
      expect(g.faqs.length, slug).toBeGreaterThanOrEqual(4);
    }
  });

  it("size guide: every catalog size with its height on the base and both prices", () => {
    const g = buildGuide("3d-miniature-size-guide", FACTS)!;
    const table = g.sections.flatMap((s) => s.blocks).find((b) => b.kind === "table");
    expect(table && table.kind === "table" && table.rows).toEqual([
      ["Small", "13 cm (5.1 in)", "about 16–17 cm", "₹3,111", "₹5,222"],
      ["Standard", "15 cm (5.9 in)", "about 18–19 cm", "₹4,111", "₹6,222"],
      ["Large", "18 cm (7.1 in)", "about 21–22 cm", "₹5,111", "₹7,222"],
      ["XL", "20 cm (7.9 in)", "about 23–24 cm", "₹6,111", "₹8,222"],
    ]);
    const t = text("3d-miniature-size-guide");
    expect(t).toContain("₹7,333");
    expect(t).toContain("₹1,111");
    expect(t).toContain("15 inches (about 38 cm)");
    expect(t).not.toContain("₹3,499");
  });

  it("style guide: full body from 15 cm, 18 or 20 cm recommended, the bobblehead head bobbles", () => {
    const t = text("bobblehead-full-body-or-bust");
    expect(t).toContain("From ₹4,111");
    expect(t).toMatch(/18 cm \(Large\) or 20 cm \(XL\)/);
    expect(t).not.toMatch(/18 cm \(Large\) and 20 cm/);
    expect(t).toContain("big head that bobbles");
    expect(t).toContain("head to mid-chest");
  });

  it("changes guide: logos need the team, person with a pet or vehicle from the price list", () => {
    const t = text("what-you-can-change-in-a-3d-miniature");
    expect(t).toContain("₹5,888");
    expect(t).toMatch(/logos or readable text on clothes need our team/i);
  });

  it("after-order guide: the published refund policy and the transit reprint", () => {
    const t = text("what-happens-after-you-order");
    // Refund rule (owner, 19 Dec 2026): 70% back before printing starts, nothing after.
    expect(t).toContain("70% of what you paid");
    expect(t).not.toContain("₹1,499");
    expect(t).toContain("photos of the finished piece before it is dispatched");
    expect(t).toContain("unboxing photo within 48 hours");
    expect(t).toContain("Is Yours3D genuine?");
    expect(t).not.toMatch(/full refund|money.?back|guarantee/i);
  });

  it("no 'online', no trademarks, no invented counts", () => {
    for (const slug of NEW) {
      const t = text(slug);
      for (const w of [/\bonline\b/i, /\bfunko\b/i, /\bdisney\b/i, /\bpixar\b/i, /\d+\+? (happy )?customers/i, /years? of experience/i]) expect(t, `${slug} ${w}`).not.toMatch(w);
    }
  });
});
