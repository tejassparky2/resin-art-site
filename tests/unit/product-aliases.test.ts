import { describe, expect, it } from "vitest";
import { PRODUCT_ALIASES, PRODUCT_USES, productAliases, productUses } from "@/lib/product-aliases";

const IDS = ["solo-figurine", "couple-figurine", "family-figurine", "pet-figurine", "religious-models", "custom-keychains", "piggy-bank", "custom-model"];

describe("product alternate names (owner, 7 Dec 2026)", () => {

  it("covers every Yours3D catalog product with the words people search", () => {
    for (const id of IDS) {
      expect(PRODUCT_ALIASES[id]?.length, id).toBeGreaterThanOrEqual(12);
      expect(PRODUCT_ALIASES[id]?.length, id).toBeLessThanOrEqual(16);
    }
    expect(Object.keys(PRODUCT_ALIASES).sort()).toEqual([...IDS].sort());
    expect(PRODUCT_ALIASES["custom-keychains"]).toContain("bag tag");
    expect(PRODUCT_ALIASES["piggy-bank"]).toContain("gullak");
    expect(PRODUCT_ALIASES["religious-models"]).toContain("murti");
    expect(PRODUCT_ALIASES["solo-figurine"]).toContain("mini me");
  });

  it("has the names from the keyword research (7 Dec 2026)", () => {
    const expected: Record<string, string[]> = {
      "solo-figurine": ["3D statue", "3D selfie", "replica doll", "action figure of yourself", "custom figurine"],
      "couple-figurine": ["couple statue", "wedding cake topper", "mummy papa anniversary gift"],
      "family-figurine": ["family statue", "mother and child statue", "gift for grandparents"],
      "pet-figurine": ["pet statue", "pet memorial statue", "dog statue for car dashboard"],
      "religious-models": ["Ganesh murti", "bhagwan ki murti", "god idol for pooja room", "god idol for car dashboard"],
      "custom-keychains": ["luggage tag", "school bag name tag", "number plate keychain", "bike keychain"],
      "piggy-bank": ["hundi", "undiyal", "saving box for kids", "piggy bank with name"],
      "custom-model": ["online 3D printing service", "3D printed name plate", "custom 3D printed parts"],
    };
    for (const [id, names] of Object.entries(expected)) {
      for (const name of names) expect(PRODUCT_ALIASES[id], `${id}: ${name}`).toContain(name);
    }
  });

  it("has no repeated name inside a product's list", () => {
    for (const [id, list] of Object.entries(PRODUCT_ALIASES)) {
      expect(new Set(list.map((a) => a.toLowerCase())).size, id).toBe(list.length);
    }
  });

  it("keeps names short: a name, not a sentence", () => {
    for (const [id, list] of Object.entries(PRODUCT_ALIASES)) {
      for (const a of list) expect(a.split(" ").length, `${id}: ${a}`).toBeLessThanOrEqual(6);
    }
  });

  it("is empty for unknown products", () => {
    expect(productAliases("no-such-product")).toEqual([]);
    expect(productUses("no-such-product")).toBe("");
  });
});

describe("popular uses (keyword plan, 7 Dec 2026)", () => {
  it("has two or three sentences for every product", () => {
    expect(Object.keys(PRODUCT_USES).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      const text = productUses(id);
      const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
      expect(sentences.length, id).toBeGreaterThanOrEqual(2);
      expect(sentences.length, id).toBeLessThanOrEqual(3);
      expect(text.length, id).toBeLessThanOrEqual(320);
    }
  });

  it("names the uses the owner confirmed", () => {
    expect(productUses("religious-models")).toMatch(/pooja room/);
    expect(productUses("religious-models")).toMatch(/home mandir/);
    expect(productUses("religious-models")).toMatch(/car dashboard/);
    expect(productUses("custom-keychains")).toMatch(/school bag name tag/);
    expect(productUses("custom-keychains")).toMatch(/luggage tag/);
    expect(productUses("custom-keychains")).toMatch(/number plate keychain/);
    expect(productUses("piggy-bank")).toMatch(/gullak/);
    expect(productUses("piggy-bank")).toMatch(/return gift/);
    expect(productUses("pet-figurine")).toMatch(/memorial statue/);
    expect(productUses("custom-model")).toMatch(/LED light/);
    expect(productUses("custom-model")).toMatch(/quote/);
  });

  it("does not repeat a phrase many times (no stuffing)", () => {
    for (const id of IDS) {
      const words = productUses(id).toLowerCase().match(/[a-z0-9]+/g) ?? [];
      const pairs = new Map<string, number>();
      for (let i = 0; i < words.length - 1; i++) {
        const pair = `${words[i]} ${words[i + 1]}`;
        pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
      }
      for (const [pair, n] of pairs) expect(n, `${id}: "${pair}"`).toBeLessThanOrEqual(2);
    }
  });
});

describe("words we never use", () => {
  // We print the colour (no paint), in PLA+ only, and never name somebody else's characters.
  const FORBIDDEN = /hand[\s-]?painted|handmade|\bpainted\b|resin|\bmetal|nylon|\bSLA\b|\bSLS\b|ceramic|marble|crystal|leather|wooden|pok[eé]mon|marvel|disney|naruto|anime/i;
  it("are in no alternate name and no uses paragraph", () => {
    for (const [id, list] of Object.entries(PRODUCT_ALIASES)) {
      for (const a of list) expect(a, `${id}: ${a}`).not.toMatch(FORBIDDEN);
    }
    for (const [id, text] of Object.entries(PRODUCT_USES)) expect(text, id).not.toMatch(FORBIDDEN);
  });
  it("no price is typed into the uses", () => {
    for (const [id, text] of Object.entries(PRODUCT_USES)) expect(text, id).not.toMatch(/₹|\bRs\b|\d+\s?cm/i);
  });
});

describe("Sparky3D theme", () => {
  it("shows no Yours3D alternate names or uses", () => {
    const before = process.env.SITE_THEME;
    process.env.SITE_THEME = "sparky";
    try {
      expect(productAliases("custom-keychains")).toEqual([]);
      expect(productUses("custom-keychains")).toBe("");
    } finally {
      if (before === undefined) delete process.env.SITE_THEME;
      else process.env.SITE_THEME = before;
    }
  });
});
