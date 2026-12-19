import { afterEach, describe, expect, it } from "vitest";
import { OG_IMAGE, pageShareMeta } from "@/lib/seo";
import { formatUpdated, isoUpdated, PAGE_UPDATED, pageUpdatedAt } from "@/lib/page-dates";
import { DEFAULT_SETTINGS, type Product } from "@/lib/site-types";
import { organizationLd, orgRefLd, productLd, shopPageLd } from "@/lib/structured-data";

/** GEO audit quick fixes (2 Dec 2026): share cards, the shop's @id on every page, real page dates. */

afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("pageShareMeta", () => {
  it("keeps the share picture, site name and locale when a page sets its own Open Graph", () => {
    const m = pageShareMeta({ title: "Cake topper", description: "A topper", url: "/cake-topper", siteName: "Yours3D" });
    expect(m.openGraph).toMatchObject({ title: "Cake topper", description: "A topper", url: "/cake-topper", siteName: "Yours3D", locale: "en_IN", type: "website" });
    expect(m.openGraph).toHaveProperty("images", [{ ...OG_IMAGE, alt: "Cake topper" }]);
    expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "Cake topper", images: [OG_IMAGE.url] });
  });

  it("marks gift guides as articles and leaves out a missing site name", () => {
    const m = pageShareMeta({ title: "Engagement gifts", description: "d", url: "/gifts/engagement", type: "article" });
    expect(m.openGraph).toMatchObject({ type: "article" });
    expect(m.openGraph).not.toHaveProperty("siteName");
  });
});

describe("the shop's @id on every page", () => {
  const settings = { ...DEFAULT_SETTINGS, brandName: "Yours3D", instagram: "@yours3dindia" };

  it("orgRefLd carries the same @id and profiles as the home page's full markup", () => {
    const ref = orgRefLd(settings);
    const [full] = organizationLd(settings, { refundPolicyPublished: false }) as unknown as [Record<string, unknown>];
    expect(ref["@type"]).toBe("OnlineStore");
    expect(ref["@id"]).toBe(full["@id"]);
    expect(ref.sameAs).toEqual(full.sameAs);
    expect(ref.sameAs).toContain("https://www.instagram.com/yours3dindia");
  });

  it("About and Contact pages point to the shop", () => {
    const about = shopPageLd("AboutPage", { name: "About Yours3D", path: "/about" });
    const contact = shopPageLd("ContactPage", { name: "Contact Yours3D", path: "/contact" });
    expect(about).toMatchObject({ "@type": "AboutPage", about: { "@id": orgRefLd(settings)["@id"] } });
    expect(contact).toMatchObject({ "@type": "ContactPage", mainEntity: { "@id": orgRefLd(settings)["@id"] } });
    expect(String(about.url)).toMatch(/\/about$/);
  });

  it("Yours3D products name the shop as manufacturer; Sparky3D Craft Co is unchanged", () => {
    const p: Product = {
      id: "solo-figurine",
      name: "Solo figurine",
      tagline: "",
      description: "",
      imageUrl: "/api/files/x",
      images: [],
      aiNotes: "",
      active: true,
      sortOrder: 0,
      sizes: [
        { id: "13cm", label: "Small · 13 cm", priceInr: 3499 },
        { id: "15cm", label: "Standard · 15 cm", priceInr: 4499 },
      ],
    };
    const opts = { reviews: [], rating: { average: 0, count: 0 }, refundPolicyPublished: false };
    const ld = productLd(p, settings, opts) as Record<string, unknown>;
    expect(ld.manufacturer).toEqual({ "@id": orgRefLd(settings)["@id"] });
    process.env.SITE_THEME = "sparky";
    expect(productLd(p, settings, opts)).not.toHaveProperty("manufacturer");
  });
});

describe("page dates", () => {
  it("uses only the listed date for a guide", () => {
    expect(pageUpdatedAt("/cake-topper")?.toISOString().slice(0, 10)).toBe(PAGE_UPDATED["/cake-topper"]);
    expect(pageUpdatedAt("/not-listed")).toBeUndefined();
  });

  it("the price guide moves forward when a product (price) is saved, other pages don't", () => {
    const later = new Date("2026-12-20T10:00:00Z");
    expect(pageUpdatedAt("/3d-miniature-price-in-india", [later])).toEqual(later);
    expect(pageUpdatedAt("/cake-topper", [later])?.toISOString().slice(0, 10)).toBe(PAGE_UPDATED["/cake-topper"]);
  });

  it("every listed date is a real YYYY-MM-DD day, not in the future", () => {
    const todayInIndia = Date.parse(isoUpdated(new Date()));
    for (const d of Object.values(PAGE_UPDATED)) {
      expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Date.parse(d)).toBeLessThanOrEqual(todayInIndia);
    }
  });

  it("formats the Updated line in Indian English", () => {
    expect(formatUpdated(new Date("2026-12-02T00:00:00Z"))).toBe("2 December 2026");
    // Late evening UTC is already the next day in India: the shown day and dateTime agree.
    const late = new Date("2026-12-02T21:00:00Z");
    expect(formatUpdated(late)).toBe("3 December 2026");
    expect(isoUpdated(late)).toBe("2026-12-03");
  });
});
