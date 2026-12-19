import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { isoDuration, siteVideos, sitemapVideos, videoBySlug, videoLd, videoPagePath, videosForPage } from "@/lib/videos";
import { googleFavoritesUrl } from "@/lib/favorites";
import { renderOrderEmail } from "@/lib/order-email-templates";

describe("real videos (SEO news, 18 Dec 2026)", () => {
  it("every video has its files, a watch page and safe sitemap text", () => {
    expect(siteVideos().length).toBeGreaterThan(0);
    for (const v of siteVideos()) {
      expect(existsSync(`public${v.src}`)).toBe(true);
      expect(existsSync(`public${v.poster}`)).toBe(true);
      expect(videoBySlug(v.slug)).toBe(v);
      expect(videoPagePath(v)).toBe(`/videos/${v.slug}`);
      // Next.js writes these into the XML sitemap without escaping.
      for (const t of [v.title, v.description]) expect(t).not.toMatch(/[&<>]/);
      expect(v.description.length).toBeLessThanOrEqual(155);
      expect(v.transcript.length).toBeGreaterThan(0);
      expect(v.uploadDate).toMatch(/[+-]\d\d:\d\d$/);
    }
  });

  it("each reel shows on its own pages", () => {
    expect(videosForPage("/").map((v) => v.slug)).toEqual(["couple-figurine-photo-to-print"]);
    expect(videosForPage("/products/couple-figurine").length).toBe(2);
    expect(videosForPage("/products/solo-figurine").map((v) => v.slug)).toEqual(["first-birthday-3d-figurine"]);
    expect(videosForPage("/products/custom-keychains").length).toBe(1);
    expect(videosForPage("/3d-miniature-from-photo").length).toBe(2);
    expect(videosForPage("/products/family-figurine")).toEqual([]);
    expect(new Set(siteVideos().map((v) => v.slug)).size).toBe(siteVideos().length);
  });

  it("markup and sitemap use absolute URLs and ISO durations", () => {
    const v = siteVideos()[0];
    const ld = videoLd(v, "https://yours3dindia.com");
    expect(ld["@type"]).toBe("VideoObject");
    expect(ld.contentUrl).toBe(`https://yours3dindia.com${v.src}`);
    expect(ld.thumbnailUrl[0]).toMatch(/^https:\/\/yours3dindia\.com\/videos\/.+\.jpg$/);
    expect(ld.duration).toBe("PT41S");
    const [s] = sitemapVideos([v], "https://yours3dindia.com");
    expect(s.content_loc).toBe(`https://yours3dindia.com${v.src}`);
    expect(s.duration).toBe(41);
    expect(isoDuration(75)).toBe("PT1M15S");
    expect(isoDuration(60)).toBe("PT1M");
  });
});

describe("Google favorites link", () => {
  it("uses the bare domain", () => {
    expect(googleFavoritesUrl("https://yours3dindia.com")).toBe("https://www.google.com/preferences/favorites?q=yours3dindia.com");
    expect(googleFavoritesUrl("https://www.yours3dindia.com/")).toBe("https://www.google.com/preferences/favorites?q=yours3dindia.com");
    expect(googleFavoritesUrl("yours3dindia.com")).toBe("https://www.google.com/preferences/favorites?q=yours3dindia.com");
  });
});
