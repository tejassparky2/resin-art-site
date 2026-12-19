import { afterEach, describe, expect, it } from "vitest";
import { localCity, localPagePath } from "@/lib/city";
import { localize } from "@/lib/localize";
import { siteTheme } from "@/lib/theme";

afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("localCity", () => {
  it("keeps Yours3D on Bengaluru (stored as Bangalore) with local delivery neighborhoods", () => {
    const blr = localCity("Bangalore");
    expect(blr).toMatchObject({ name: "Bengaluru", search: "Bangalore", slug: "bangalore", isBengaluru: true });
    expect(blr.areas).toContain("Indiranagar");
    expect(blr.areas).toContain("Whitefield");
    expect(localCity("")).toMatchObject({ isBengaluru: true });
    expect(localPagePath("Bangalore")).toBe("/3d-miniature-bangalore");
  });

  it("maps Delhi NCR towns to the Delhi NCR page", () => {
    for (const c of ["Delhi NCR", "New Delhi", "Gurugram", "Noida"]) {
      expect(localCity(c)).toMatchObject({ name: "Delhi NCR", slug: "delhi-ncr", isBengaluru: false });
    }
    expect(localPagePath("Delhi NCR")).toBe("/3d-miniature-delhi-ncr");
  });

  it("has no local page for a city without one", () => {
    expect(localPagePath("Pune")).toBeNull();
  });
});

describe("localize", () => {
  const text = "Custom 3D printing in Bengaluru (Bangalore) on our Bambu Lab A1 or Snapmaker U1 FDM printers.";

  it("leaves Yours3D copy untouched", () => {
    expect(localize(text, "Bangalore")).toBe(text);
  });

  it("rewrites the city, and the printer models only on Sparky", () => {
    expect(localize(text, "Delhi NCR")).toBe("Custom 3D printing in Delhi NCR (Delhi NCR) on our Bambu Lab A1 or Snapmaker U1 FDM printers.");
    process.env.SITE_THEME = "sparky";
    expect(siteTheme()).toBe("sparky");
    expect(localize(text, "Delhi NCR")).toBe("Custom 3D printing in Delhi NCR (Delhi NCR) on our FDM printers.");
  });
});

describe("sparkyNoindex", () => {
  it("never hides anything on Yours3D", async () => {
    const { sparkyNoindex } = await import("@/lib/theme");
    expect(sparkyNoindex("/gifts/for-wife")).toBe(false);
  });

  it("leaves out Yours3D-only pages on Sparky, keeps Sparky's own pages", async () => {
    process.env.SITE_THEME = "sparky";
    const { sparkyNoindex } = await import("@/lib/theme");
    expect(sparkyNoindex("/recent-orders")).toBe(true);
    for (const p of ["/gifts", "/gifts/for-wife", "/custom-bobblehead", "/3d-miniature-price-in-india"]) expect(sparkyNoindex(p)).toBe(false);
    for (const p of ["/", "/products", "/products/solo-figurine", "/3d-miniature-delhi-ncr", "/about", "/contact", "/studio", "/giftsx", "/terms", "/privacy", "/corporate-gifts", "/3d-printing-service"]) {
      expect(sparkyNoindex(p)).toBe(false);
    }
  });
});

describe("postalAddress & organizationLd", () => {
  const delhiAddress = "B-118, Main Market Road, Block B, Yamuna Vihar, North East Delhi, Delhi 110053, India";
  it("parses Yours3D's Bengaluru address with PIN and Karnataka region", async () => {
    const { postalAddress } = await import("@/lib/structured-data");
    expect(postalAddress({ city: "Bangalore", address: "Nagpura, Bengaluru 560086" })).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Nagpura",
      addressLocality: "Bengaluru",
      addressRegion: "Bengaluru",
      postalCode: "560086",
      addressCountry: "IN",
    });
    expect(postalAddress({ city: "Bangalore", address: "Nagapura, Bengaluru, Karnataka 560086" })).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Nagapura",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560086",
      addressCountry: "IN",
    });
    expect(postalAddress({ city: "Bangalore", address: "" })).toEqual({
      "@type": "PostalAddress",
      addressLocality: "Bangalore",
      addressCountry: "IN",
    });
  });

  it("gives Sparky a full street address with PIN", async () => {
    process.env.SITE_THEME = "sparky";
    const { postalAddress } = await import("@/lib/structured-data");
    expect(postalAddress({ city: "Delhi NCR", address: delhiAddress })).toEqual({
      "@type": "PostalAddress",
      streetAddress: "B-118, Main Market Road, Block B, Yamuna Vihar, North East Delhi",
      addressLocality: "Delhi",
      addressRegion: "Delhi",
      postalCode: "110053",
      addressCountry: "IN",
    });
  });

  it("deduplicates sameAs when YouTube is accidentally pasted into Facebook, and emits PNG logo", async () => {
    const { organizationLd } = await import("@/lib/structured-data");
    const { DEFAULT_SETTINGS } = await import("@/lib/site-types");
    const org = organizationLd(
      {
        ...DEFAULT_SETTINGS,
        city: "Bangalore",
        instagram: "yours3dindia",
        facebook: "https://youtube.com/@yours3dindia",
        youtube: "https://youtube.com/@yours3dindia",
      },
      { refundPolicyPublished: true },
    )[0] as { logo?: string; sameAs?: string[] };
    expect(org.logo).toMatch(/\/android-chrome-512x512\.png$/);
    expect(org.sameAs).toEqual([
      "https://www.instagram.com/yours3dindia",
      "https://youtube.com/@yours3dindia",
      DEFAULT_SETTINGS.linkedin,
      // Yours3D's claimed JustDial listing (owner, 1 Dec 2026).
      "https://chatgpt.com/b/yours3dindia",
      "https://www.justdial.com/Bangalore/Yours-3D-India/080PXX80-XX80-261111011431-D9X4_BZDET",
      "https://www.indiamart.com/yours-3d-india/",
      "https://www.exportersindia.com/yours-3d-india/",
    ]);
  });
});

describe("sparkyOldLink", () => {
  it("redirects old Shopify links only on Sparky", async () => {
    const { sparkyOldLink } = await import("@/lib/theme");
    expect(sparkyOldLink("/products/raghavendra-swamy")).toBeNull();
    process.env.SITE_THEME = "sparky";
    expect(sparkyOldLink("/products/raghavendra-swamy")).toBe("/products/religious-models");
    expect(sparkyOldLink("/collections/all/")).toBe("/products");
    expect(sparkyOldLink("/products/solo-figurine")).toBeNull();
    expect(sparkyOldLink("/recent-orders")).toBe("/products");
    expect(sparkyOldLink("/send-gift-to-india")).toBe("/products");
    expect(sparkyOldLink("/gifts/for-wife")).toBeNull();
    expect(sparkyOldLink("/custom-bobblehead")).toBeNull();
    expect(sparkyOldLink("/corporate-gifts")).toBeNull();
  });
});
