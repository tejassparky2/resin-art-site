import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { PanIndiaDeliveryStrip } from "@/components/site/pan-india-strip";
import { arrivalWindow } from "@/lib/delivery";
import { headerNavLinks } from "@/lib/nav";
import { filterByCity, MIN_PAN_INDIA_CITIES, panIndiaCities } from "@/lib/pan-india-proof";
import { CALCULATOR_PATH, CALCULATOR_TITLE, calculatorDescription, calculatorWhatsappText, evaluateTargetDate, studioHrefForType } from "@/lib/price-calculator";
import { META_DESCRIPTION_MAX } from "@/lib/meta-text";
import { DEFAULT_SETTINGS, type Product } from "@/lib/site-types";
import { sparkyNoindex, sparkyOldLink } from "@/lib/theme";

afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("Round 2 Exp 1: National nav & religious-models pan-India title", () => {
  it("Yours3D header links How it works to /3d-miniature-from-photo and includes Bobbleheads", () => {
    const links = headerNavLinks({ hasGallery: true });
    expect(links.find((l) => l.label === "How it works")?.href).toBe("/3d-miniature-from-photo");
    expect(links.find((l) => l.label === "Bobbleheads")?.href).toBe("/custom-bobblehead");
    expect(links.some((l) => l.href === "/recent-orders")).toBe(true);
    expect(headerNavLinks({ hasGallery: false }).some((l) => l.href === "/recent-orders")).toBe(false);
  });

  it("Sparky3D header stays completely unchanged", () => {
    process.env.SITE_THEME = "sparky";
    const links = headerNavLinks({ hasGallery: true, localPage: "/3d-miniature-delhi-ncr", localCityName: "Delhi NCR" });
    expect(links.find((l) => l.label === "How it works")?.href).toBe("/#how");
    expect(links.some((l) => l.href === "/custom-bobblehead")).toBe(false);
    expect(links.some((l) => l.href === "/3d-miniature-delhi-ncr")).toBe(true);
  });

  it("religious-models SEO title targets India (not Bengaluru) and fits <= 43 chars", () => {
    const src = readFileSync("app/(site)/products/[id]/page.tsx", "utf8");
    const m = src.match(/"religious-models":\s*"([^"]+)"/);
    expect(m?.[1]).toBe("Custom 3D Printed Idols & Murti, India");
    expect(m![1].length).toBeLessThanOrEqual(43);
    expect(m![1]).not.toMatch(/Bengaluru|Bangalore/i);
  });
});

describe("Round 2 Exp 2: LandingStickyBar Sparky guard", () => {
  it("renders on Yours3D and returns null on Sparky3D", () => {
    expect(LandingStickyBar({ previewHref: "/studio", whatsapp: "919164748401" })).not.toBeNull();
    process.env.SITE_THEME = "sparky";
    expect(LandingStickyBar({ previewHref: "/studio", whatsapp: "919164748401" })).toBeNull();
  });
});

describe("Round 2 Exp 3: Live Price & Delivery Calculator", () => {
  const catalog: Pick<Product, "id" | "name" | "sizes">[] = [
    { id: "solo-figurine", name: "Solo figurine", sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 3499 }] },
    { id: "couple-figurine", name: "Couple figurine", sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 5999 }] },
    { id: "pet-figurine", name: "Pet figurine", sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 2499 }] },
    { id: "piggy-bank", name: "Name Piggy Bank", sizes: [{ id: "std", label: "Standard", priceInr: 999 }] },
  ];

  it("title <= 43 chars, description uses live range without ₹999 leak, and Sparky hides/redirects it", () => {
    expect(CALCULATOR_TITLE.length).toBeLessThanOrEqual(43);
    const desc = calculatorDescription(catalog, { minDays: 7, maxDays: 10 });
    expect(desc.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    expect(desc).toContain("₹2,499–₹5,999");
    expect(desc).not.toContain("₹999");

    expect(sparkyNoindex(CALCULATOR_PATH)).toBe(false);
    expect(sparkyOldLink(CALCULATOR_PATH)).toBeNull();
    process.env.SITE_THEME = "sparky";
    expect(sparkyNoindex(CALCULATOR_PATH)).toBe(true);
    expect(sparkyOldLink(CALCULATOR_PATH)).toBe("/3d-miniature-price-in-india");
  });

  it("evaluates target event dates from real arrivalWindow() maths (safe / tight / too-soon)", () => {
    const now = new Date("2026-12-07T06:00:00Z"); // India: 7 Dec 2026; DEFAULT_SETTINGS window = 7–10 days (to 17 Dec, safeFrom 19 Dec)
    const w = arrivalWindow(DEFAULT_SETTINGS, now)!;
    expect(evaluateTargetDate("2026-12-25", w, now)?.status).toBe("safe");
    expect(evaluateTargetDate("2026-12-18", w, now)?.status).toBe("tight");
    expect(evaluateTargetDate("2026-12-12", w, now)?.status).toBe("too-soon");
    expect(evaluateTargetDate("", w, now)).toBeNull();
    expect(evaluateTargetDate("2026-12-25", null, now)).toBeNull();
  });

  it("builds studio links only for active products and pre-fills WhatsApp quote text", () => {
    expect(studioHrefForType("couple", catalog)).toBe("/studio?product=couple-figurine");
    expect(studioHrefForType("personVehicle", catalog)).toBe("/studio");
    expect(studioHrefForType("keychain", catalog)).toBe("/studio");

    const msg = calculatorWhatsappText({ title: "Family figurine (4 people), Standard · 15 cm", totalInr: 9999, needBy: "2026-12-25" });
    expect(msg).toContain("Family figurine (4 people)");
    expect(msg).toContain("₹9,999");
    expect(msg).toContain("2026-12-25");
  });
});

describe("Round 2 Exp 4: DB-backed pan-India delivery proof (>=3 cities)", () => {
  it("returns null until at least 3 distinct real cities are tagged", () => {
    expect(MIN_PAN_INDIA_CITIES).toBe(3);
    expect(panIndiaCities([])).toBeNull();
    expect(panIndiaCities([{ city: "" }, { city: "   " }, { city: null }])).toBeNull();
    expect(panIndiaCities([{ city: "Bengaluru" }, { city: "bengaluru" }, { city: "" }])).toBeNull();
    expect(panIndiaCities([{ city: "Bengaluru" }, { city: "Mumbai" }, { city: "mumbai" }])).toBeNull();
  });

  it("returns deduplicated tagged cities sorted by frequency once >= 3 exist, and filters accurately", () => {
    const items = [
      { id: "1", city: "Mumbai" },
      { id: "2", city: "Hyderabad" },
      { id: "3", city: " mumbai " },
      { id: "4", city: "Pune" },
      { id: "5", city: "" },
    ];
    const cities = panIndiaCities(items);
    expect(cities).not.toBeNull();
    expect(cities!.map((c) => `${c.city}:${c.count}`)).toEqual(["Mumbai:2", "Hyderabad:1", "Pune:1"]);
    expect(filterByCity(items, "mumbai").map((i) => i.id)).toEqual(["1", "3"]);
    expect(filterByCity(items, "pune").map((i) => i.id)).toEqual(["4"]);
    expect(filterByCity(items, null)).toHaveLength(5);
  });

  it("PanIndiaDeliveryStrip renders nothing for <3 cities and on Sparky3D, and renders for >=3 on Yours3D", () => {
    expect(PanIndiaDeliveryStrip({ items: [{ city: "Mumbai" }, { city: "Pune" }] })).toBeNull();
    const three = [{ city: "Mumbai" }, { city: "Pune" }, { city: "Hyderabad" }];
    expect(PanIndiaDeliveryStrip({ items: three })).not.toBeNull();
    process.env.SITE_THEME = "sparky";
    expect(PanIndiaDeliveryStrip({ items: three })).toBeNull();
  });
});

describe("Round 2 Exp 6: Hinglish guide on /3d-miniature-from-photo", () => {
  it("uses verified product facts (PLA+, no paint/resin, free delivery) and no hardcoded rupee prices", () => {
    const src = readFileSync("app/(site)/3d-miniature-from-photo/page.tsx", "utf8");
    const start = src.indexOf('data-testid="hinglish-guide"');
    const end = src.indexOf("</section>", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const block = src.slice(start, end);
    expect(block).toContain("Photo se 3D miniature kaise banwayein?");
    expect(block).toContain("PLA+");
    expect(block).toContain("no paint, no resin");
    expect(block).toContain("free");
    expect(block).toContain("formatInr(");
    expect(block).not.toMatch(/₹\s?\d/);
  });
});
