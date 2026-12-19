import { latestDate } from "@/lib/sitemap-images";

/**
 * The day a Yours3D guide's own words last changed (YYYY-MM-DD), for the sitemap's
 * lastmod and the "Updated" line on the price guide (GEO audit, 2 Dec 2026).
 * Only real edits: bump a page's date when you change what it says, never just to
 * look fresh. A page that isn't listed gets no lastmod (the sitemap's rule).
 */
export const PAGE_UPDATED: Record<string, string> = {
  "/": "2026-12-07",
  "/3d-miniature-price-in-india": "2026-12-18",
  "/3d-miniature-price-calculator": "2026-12-07",
  "/3d-miniature-from-photo": "2026-12-07",
  "/3d-miniature-comparison": "2026-12-07",
  "/3d-miniature-bangalore": "2026-12-07",
  "/cake-topper": "2026-12-02",
  "/custom-bobblehead": "2026-12-14",
  "/reviews": "2026-12-02",
  "/gifts/engagement": "2026-12-18",
  "/gifts/pet-miniature": "2026-12-07",
  "/gifts/for-parents": "2026-12-18",
  "/gifts/for-kids": "2026-12-19",
  "/gifts/christmas": "2026-12-07",
  // New Year plan (8 Dec 2026): gym and travel ideas, the 20 cm size and new questions.
  "/gifts/new-year": "2026-12-08",
  // Bulk and return-gift pages (bulk plan, 3 Dec 2026).
  "/3d-printed-return-gifts": "2026-12-03",
  "/bulk-3d-miniatures": "2026-12-10",
  "/employee-award-mementos": "2026-12-10",
  "/corporate-gifts": "2026-12-10",
  "/gifts/birthday": "2026-12-18",
  // 2 Dec 2026 (owner: "do A B C F"): shorter titles on every gift guide, share cards and short answers.
  "/gifts/anniversary": "2026-12-18",
  "/gifts/wedding": "2026-12-18",
  "/gifts/family": "2026-12-18",
  "/gifts/for-couples": "2026-12-07",
  "/gifts/for-husband": "2026-12-07",
  "/gifts/for-wife": "2026-12-07",
  "/gifts/for-girlfriend": "2026-12-07",
  "/gifts/for-boyfriend": "2026-12-07",
  // New Year plan (8 Dec 2026): couple and trip ideas, the 20 cm size and new questions.
  "/gifts/valentines": "2026-12-19",
  "/gifts/retirement-farewell": "2026-12-02",
  "/custom-anime-figurine": "2026-12-07",
  "/3d-miniature-with-bike-or-car": "2026-12-07",
  "/about": "2026-12-07",
  "/privacy": "2026-12-18",
  "/faq": "2026-12-19",
  "/send-gift-to-india": "2026-12-02",
  // Keyword plan (7 Dec 2026): the A to Z of what we print, and the name plate page.
  "/3d-printing-service": "2026-12-07",
  "/3d-printed-name-plate": "2026-12-07",
  // 8 Dec 2026: links to the gym and travel pages.
  "/gifts": "2026-12-18",
  // Round 2 (7 Dec 2026): the couple product page got its own answer, size table and questions.
  "/products/couple-figurine": "2026-12-07",
  // All-India lift (14 Dec 2026): building models section and questions.
  "/products/custom-model": "2026-12-14",
  // Compete plan (7 Dec 2026): the guide hub and its six articles (slugs in lib/guides.ts).
  "/guides": "2026-12-14",
  "/guides/custom-3d-miniature-cost-india": "2026-12-07",
  "/guides/corporate-mini-me-figurines-cost": "2026-12-07",
  "/guides/best-photo-for-3d-miniature": "2026-12-07",
  "/guides/3d-printed-vs-hand-painted-vs-resin": "2026-12-07",
  "/guides/gift-order-by-dates": "2026-12-07",
  "/guides/couple-anniversary-gift-ideas": "2026-12-07",
  // Customer-question guides (14 Dec 2026), from what customers ask in the design chat.
  "/guides/3d-miniature-size-guide": "2026-12-14",
  "/guides/bobblehead-full-body-or-bust": "2026-12-14",
  "/guides/what-you-can-change-in-a-3d-miniature": "2026-12-14",
  "/guides/what-happens-after-you-order": "2026-12-14",
  // New Year plan, part A (8 Dec 2026): gym and fitness mini-me, travel and honeymoon figurine.
  "/gym-fitness-figurine": "2026-12-08",
  "/travel-figurine": "2026-12-08",
};

/** Pages whose prices come from the catalog: they also change when a product is saved. */
const PRICED_PAGES = new Set(["/3d-miniature-price-in-india", "/3d-miniature-price-calculator"]);

/** When a page last changed: its own text, or (for the price guide) the latest product save. */
export function pageUpdatedAt(path: string, productDates?: Iterable<Date>): Date | undefined {
  const own = PAGE_UPDATED[path];
  const products = PRICED_PAGES.has(path) && productDates ? [...productDates] : [];
  return latestDate([own, ...products]);
}

/** "2 December 2026" (India). */
export function formatUpdated(d: Date): string {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
}

/** The same day as formatUpdated, as YYYY-MM-DD for <time dateTime>. */
export function isoUpdated(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
