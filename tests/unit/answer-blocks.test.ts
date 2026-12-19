import { describe, expect, it } from "vitest";
import { animeAnswer, bobbleheadAnswer, calculatorAnswer, giftsAnswer, comparisonAnswer, fromPhotoAnswer, localAnswer, priceAnswer, vehicleAnswer, wordCount, type AnswerFacts } from "@/lib/answer-blocks";
import type { Product } from "@/lib/site-types";

const sizes = (a: number, b: number, c: number) => [
  { id: "13cm", label: "Small · 13 cm", priceInr: a },
  { id: "15cm", label: "Standard · 15 cm", priceInr: b },
  { id: "18cm", label: "Large · 18 cm", priceInr: c },
];
type Item = Pick<Product, "id" | "name" | "sizes">;
// The live catalog's shape on 2 Dec 2026, plus a family figurine (the longest answer).
const LIVE: Item[] = [
  { id: "solo-figurine", name: "Solo figurine", sizes: sizes(3499, 4499, 5499) },
  { id: "couple-figurine", name: "Couple figurine", sizes: sizes(5999, 6999, 7999) },
  { id: "pet-figurine", name: "Pet figurine", sizes: sizes(2499, 3499, 4499) },
  { id: "custom-model", name: "Custom 3D model", sizes: [{ id: "small", label: "Small", priceInr: null }] },
  { id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "std", label: "Standard", priceInr: 999 }] },
];
const FAMILY: Item[] = [...LIVE, { id: "family-figurine", name: "Family figurine", sizes: sizes(7499, 8499, 9499) }];
const REPRICED: Item[] = LIVE.map((p) => ({ ...p, sizes: p.sizes.map((s) => ({ ...s, priceInr: s.priceInr ? s.priceInr + 111 : s.priceInr })) }));

/** Owner, 2 Dec 2026 ("do C"): one stand-alone answer of about 130–170 words per guide page, every price from the catalog. */
const facts = (products = LIVE, window: AnswerFacts["window"] = { minDays: 7, maxDays: 10 }): AnswerFacts => ({ brand: "Yours 3D India", city: "Bengaluru", products, window });
const all = (f: AnswerFacts) => [priceAnswer(f), fromPhotoAnswer(f), comparisonAnswer(f), localAnswer({ ...f, cityName: "Bengaluru" }), bobbleheadAnswer(f), giftsAnswer(f), animeAnswer(f), vehicleAnswer(f), calculatorAnswer(f)];

describe("guide answer blocks", () => {
  it("stand alone at 130–170 words, with and without a delivery window", () => {
    for (const f of [facts(), facts(LIVE, null), facts(REPRICED), facts(FAMILY)]) {
      for (const a of all(f)) {
        expect(wordCount(a.answer), a.question).toBeGreaterThanOrEqual(130);
        expect(wordCount(a.answer), a.question).toBeLessThanOrEqual(170);
        expect(a.answer).toContain("Yours 3D India");
        expect(a.answer).toContain("Bengaluru");
      }
    }
  });

  it("take every price from the catalog", () => {
    expect(priceAnswer(facts()).answer).toContain("₹2,499 to ₹7,999");
    expect(priceAnswer(facts(REPRICED)).answer).toContain("₹2,610 to ₹8,110");
    expect(priceAnswer(facts(FAMILY)).answer).toContain("a family at ₹7,499");
    expect(bobbleheadAnswer(facts()).answer).toContain("starts at ₹3,499 and a couple at ₹5,999");
    expect(bobbleheadAnswer(facts(REPRICED)).answer).toContain("₹3,610");
    expect(fromPhotoAnswer(facts()).answer).toContain("starts at ₹3,499");
    expect(localAnswer({ ...facts(), cityName: "Bengaluru" }).answer).toContain("A single figure starts at ₹3,499, a couple at ₹5,999 and a pet on its own at ₹2,499.");
  });

  it("say only owner-confirmed facts", () => {
    for (const a of all(facts())) {
      expect(a.answer).not.toMatch(/resin|full-colour|soap|dishwasher|sunlight|spring|years/i);
      expect(a.answer).toMatch(/free design preview/);
      expect(a.answer).toMatch(/multi-colour/);
    }
    expect(priceAnswer(facts()).answer).toContain("Pieces up to 15 inches (about 38 cm) are made on request");
    expect(priceAnswer(facts()).answer).toContain("13 cm (5.1 in), 15 cm (5.9 in) and 18 cm (7.1 in)");
    expect(priceAnswer(facts()).answer).toContain("typically in 7–10 days and often sooner");
    expect(priceAnswer(facts(LIVE, null)).answer).not.toContain("days");
  });
});
