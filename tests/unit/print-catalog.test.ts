import { afterEach, describe, expect, it } from "vitest";
import { PAGE_UPDATED } from "@/lib/page-dates";
import { NAME_PLATE_PATH, NAME_PLATE_TITLE, PRINT_GROUPS, PRINTING_H1, PRINTING_TITLE, namePlateDescription, printGroups } from "@/lib/print-catalog";
import { sparkyNoindex, sparkyOldLink } from "@/lib/theme";

/** Keyword plan, 7 Dec 2026: /3d-printing-service is the A to Z of what we print; one new page for name plates. */

afterEach(() => {
  delete process.env.SITE_THEME;
});

// The live brand suffix is " · Yours 3D India" (17 characters): a page's own title of 43 keeps the whole tag at 60.
const OWN_MAX = 43;
// We print the colour (no paint), in PLA+, and never name somebody else's characters. Nothing with a flame or for food.
const FORBIDDEN = /hand[\s-]?painted|handmade|\bpainted\b|resin|\bmetal|nylon|\bSLA\b|\bSLS\b|ceramic|marble|crystal|leather|wooden|pok[eé]mon|marvel|disney|naruto|anime|diya|candle|tea ?light|cookie|₹|\bRs\b/i;

describe("what we 3D print", () => {
  it("has the seven groups, each with a sentence and a readable list", () => {
    expect(PRINT_GROUPS.map((g) => g.id)).toEqual(["gifts-decor", "home-desk", "toys-figures", "events-weddings", "business-corporate", "school-hobby", "prototypes-parts"]);
    for (const g of PRINT_GROUPS) {
      expect(g.intro, g.id).toMatch(/\.$/);
      expect(g.items.length, g.id).toBeGreaterThanOrEqual(6);
      expect(g.items.length, g.id).toBeLessThanOrEqual(14);
    }
  });

  it("names the things people ask to get printed", () => {
    const all = PRINT_GROUPS.flatMap((g) => g.items.map((i) => i.label)).join(" | ").toLowerCase();
    for (const word of [
      "name plates", "lamps", "lithophane photo lamps", "led light", "planters", "vases", "wall art", "coasters", "ornaments", "bookmarks", "pen stands",
      "phone and mobile stands", "laptop stands", "desk organisers", "toys", "fidget toys", "action figures", "chess sets", "cosplay props", "helmets and masks",
      "cake toppers", "trophies", "logos", "qr code stands", "prototypes", "enclosures", "spare parts", "replacement parts", "jigs and fixtures",
      "architectural models", "house and building models", "school and college project models",
    ]) {
      expect(all, word).toContain(word);
    }
  });

  it("says each thing once and uses no word we never use", () => {
    const labels = PRINT_GROUPS.flatMap((g) => g.items.map((i) => i.label.toLowerCase()));
    expect(new Set(labels).size).toBe(labels.length);
    for (const g of PRINT_GROUPS) {
      expect(`${g.title} ${g.intro}`, g.id).not.toMatch(FORBIDDEN);
      for (const i of g.items) expect(i.label, i.label).not.toMatch(FORBIDDEN);
    }
  });

  it("links the pages we have, and a product only when the shop lists it", () => {
    const hrefs = PRINT_GROUPS.flatMap((g) => g.items.map((i) => i.href)).filter(Boolean);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of [NAME_PLATE_PATH, "/cake-topper", "/custom-bobblehead", "/employee-award-mementos", "/corporate-gifts", "/products/custom-keychains"]) {
      expect(hrefs, href).toContain(href);
    }
    const none = printGroups([]).flatMap((g) => g.items);
    expect(none.some((i) => i.href?.startsWith("/products/"))).toBe(false);
    expect(none.map((i) => i.label)).toContain("Piggy banks (gullak) with a name");
    const some = printGroups(["piggy-bank"]).flatMap((g) => g.items);
    expect(some.filter((i) => i.href?.startsWith("/products/")).map((i) => i.href)).toEqual(["/products/piggy-bank"]);
  });
});

describe("titles and descriptions", () => {
  it("fit in Google's 60 characters with the brand", () => {
    for (const t of [PRINTING_TITLE, NAME_PLATE_TITLE]) expect(t.length, t).toBeLessThanOrEqual(OWN_MAX);
    expect(PRINTING_TITLE).toMatch(/3D Printing Service Online/);
    expect(PRINTING_TITLE).toMatch(/India/);
    expect(PRINTING_H1).toMatch(/3D printing service online/);
    expect(PRINTING_H1).toMatch(/all over India/);
  });

  it("the name plate description is whole sentences with no price", () => {
    const d = namePlateDescription("Bengaluru");
    expect(d.length).toBeLessThanOrEqual(155);
    expect(d).toMatch(/home and desk/);
    expect(d).toMatch(/quote on WhatsApp/);
    expect(d).toMatch(/Bengaluru/);
    expect(d).not.toMatch(FORBIDDEN);
    expect(d).toMatch(/\.$/);
  });

  it("both pages carry a real last-edit date", () => {
    for (const p of ["/3d-printing-service", NAME_PLATE_PATH]) expect(PAGE_UPDATED[p], p).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("Sparky3D Craft Co", () => {
  it("does not have the name plate page", () => {
    expect(sparkyNoindex(NAME_PLATE_PATH)).toBe(false);
    process.env.SITE_THEME = "sparky";
    expect(sparkyNoindex(NAME_PLATE_PATH)).toBe(true);
    expect(sparkyOldLink(NAME_PLATE_PATH)).toBe("/3d-printing-service");
  });
});
