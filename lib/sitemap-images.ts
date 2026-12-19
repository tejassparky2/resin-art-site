/**
 * Which image URLs the sitemap may list for Google Images (audit 1 Dec 2026:
 * every /api/files/<id> image has to be a public shop or gallery photo).
 * Our own static files (/showcase/…) are fine; a stored /api/files image only
 * when it is in `publicFiles` (kind "admin": uploaded in the admin, served
 * without noindex). Customer uploads, AI designs, order and review photos,
 * external URLs (unless `allowExternal`) and anything else are left out.
 */
export function sitemapImages(urls: (string | null | undefined)[], publicFiles: Set<string>, opts: { allowExternal?: boolean } = {}): string[] {
  const keep = urls.filter((u): u is string => Boolean(u)).filter((u) => {
    if (u.startsWith("/api/files/")) return publicFiles.has(u.split(/[?#]/)[0]);
    if (opts.allowExternal && /^https:\/\//.test(u)) return true;
    return u.startsWith("/") && !u.startsWith("//") && !u.startsWith("/api/");
  });
  return [...new Set(keep)];
}

/** Gallery pieces whose customer's OK is on record (older items without it are not listed). */
export function consentedGallery<T extends { consentAt: Date | null }>(items: T[]): T[] {
  return items.filter((g) => g.consentAt !== null);
}

/**
 * Gallery pieces with this product's own orders first, the rest in their saved order.
 * The product page shows the first six, so a couple page leads with real couple pieces.
 */
export function productFirst<T extends { productId: string | null }>(items: T[], productId: string): T[] {
  return [...items.filter((g) => g.productId === productId), ...items.filter((g) => g.productId !== productId)];
}

/** How many "Made for real customers" photos a product page shows. */
export const PRODUCT_GALLERY_SHOWN = 6;

/** The latest of these dates, or undefined: a lastmod only from real saved dates, never "now". */
export function latestDate(dates: (Date | string | null | undefined)[]): Date | undefined {
  const times = dates
    .map((d) => (d instanceof Date ? d.getTime() : d ? Date.parse(d) : NaN))
    .filter((t) => Number.isFinite(t));
  return times.length ? new Date(Math.max(...times)) : undefined;
}
