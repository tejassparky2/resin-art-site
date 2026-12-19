import type { MetadataRoute } from "next";
import { getPolicies, getPublishedPolicies, getSettings, listPublicGallery, listProducts, productUpdatedAt } from "@/lib/data/site";
import { localPagePath } from "@/lib/city";
import { GIFT_GUIDES } from "@/lib/gifts";
import { SPARKY_GIFT_GUIDES } from "@/lib/sparky-gifts";
import { showcaseFor, showcaseSets } from "@/lib/showcase";
import { consentedGallery, latestDate, PRODUCT_GALLERY_SHOWN, productFirst, sitemapImages } from "@/lib/sitemap-images";
import { publicFileUrls } from "@/lib/storage";
import { isSparky, sparkyNoindex } from "@/lib/theme";
import { NAME_PLATE_PATH } from "@/lib/print-catalog";
import { pageUpdatedAt } from "@/lib/page-dates";
import { GUIDE_SLUGS, guidePath, GUIDES_PATH } from "@/lib/guides";
import { GYM_PATH, TRAVEL_PATH } from "@/lib/landing-meta";
import { siteVideos, sitemapVideos, VIDEOS_PATH, videoPagePath, videosForPage } from "@/lib/videos";

// Policy pages appear once they are published in /admin/pages.
export const dynamic = "force-dynamic";

/**
 * Every public page, with product and gallery photos for Google Images.
 * Only public photos are listed (shop images uploaded in the admin, gallery
 * pieces with the customer's OK on record), and Yours3D pages get a lastmod
 * only where a real saved date exists: a product's last save, a policy's
 * "last updated", a guide's last real edit (lib/page-dates.ts). Pages without
 * one simply have no lastmod.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const abs = (u: string) => (u.startsWith("/") ? `${base}${u}` : u);
  const [policies, products, allGallery, settings, policyDates, productDates] = await Promise.all([
    getPublishedPolicies().catch(() => []),
    listProducts().catch(() => []),
    listPublicGallery().catch(() => []),
    getSettings().catch(() => null),
    getPolicies().catch(() => null),
    productUpdatedAt().catch(() => new Map<string, Date>()),
  ]);
  const gallery = consentedGallery(allGallery);
  const stored = [...products.flatMap((p) => [p.imageUrl, ...p.images]), ...gallery.map((g) => g.imageUrl)].filter((u): u is string => Boolean(u));
  const publicFiles = await publicFileUrls(stored).catch(() => new Set<string>());
  // lastmod and dropping external image URLs are Yours3D only; Sparky3D Craft Co keeps its old shape.
  const yours = !isSparky();
  const images = (urls: (string | null | undefined)[]) => sitemapImages(urls, publicFiles, { allowExternal: !yours }).map(abs);
  const dated = yours;
  const lastModified = (d: Date | undefined) => (dated && d ? { lastModified: d } : {});
  // Google & Bing (July 2025) ignore changefreq and priority and rely on honest lastmod.
  // Drop them on Yours3D only; Sparky3D Craft Co keeps its old sitemap shape.
  const hints = (changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>, priority: number) =>
    yours ? {} : { changeFrequency, priority };
  const catalogLatest = latestDate([...productDates.values()]);
  const galleryLatest = latestDate(allGallery.map((g) => g.createdAt));
  const homeLatest = latestDate([pageUpdatedAt("/"), catalogLatest, galleryLatest]);
  const localPage = localPagePath(settings?.city);
  const page = (path: string) => lastModified(pageUpdatedAt(path, productDates.values()));
  const all: MetadataRoute.Sitemap = [
    { url: `${base}/`, ...lastModified(homeLatest), ...hints("weekly", 1), images: images([...showcaseSets().map((s) => s.print), ...gallery.slice(0, 10).map((g) => g.imageUrl)]) },
    { url: `${base}/products`, ...lastModified(catalogLatest), ...hints("weekly", 0.9) },
    ...products.map((p) => ({
      url: `${base}/products/${p.id}`,
      // The product's last save, or the day its page's own words last changed (lib/page-dates.ts), whichever is later.
      ...lastModified(latestDate([productDates.get(p.id), pageUpdatedAt(`/products/${p.id}`)])),
      ...hints("weekly", 0.9),
      // Yours3D: also the real print photos shown on the page (lib/showcase.ts) and this product's own
      // real orders among the six it shows, with the customer's OK on record (round 2, 7 Dec 2026).
      images: images([
        p.imageUrl,
        ...p.images,
        ...(yours ? showcaseFor(p.id).map((s) => s.print) : []),
        ...(yours ? productFirst(allGallery, p.id).slice(0, PRODUCT_GALLERY_SHOWN).filter((g) => g.productId === p.id && g.consentAt !== null).map((g) => g.imageUrl) : []),
      ]),
    })),
    { url: `${base}/3d-miniature-from-photo`, ...page("/3d-miniature-from-photo"), ...hints("monthly", 0.8) },
    { url: `${base}/3d-miniature-price-in-india`, ...page("/3d-miniature-price-in-india"), ...hints("weekly", 0.8) },
    { url: `${base}/3d-miniature-price-calculator`, ...page("/3d-miniature-price-calculator"), ...hints("weekly", 0.8) },
    { url: `${base}/3d-miniature-comparison`, ...page("/3d-miniature-comparison"), ...hints("monthly", 0.7) },
    ...(localPage ? [{ url: `${base}${localPage}`, ...page(localPage), ...hints("monthly", 0.7) }] : []),
    // Real finished pieces (owner, 10 Nov 2026); listed once there is at least one.
    ...(allGallery.length
      ? [{ url: `${base}/recent-orders`, ...lastModified(galleryLatest), ...hints("weekly", 0.8), images: images(gallery.slice(0, 50).map((g) => g.imageUrl)) }]
      : []),
    { url: `${base}/corporate-gifts`, ...page("/corporate-gifts"), ...hints("monthly", 0.8) },
    // Yours3D's bulk pages (bulk plan, 3 Dec 2026); Sparky3D Craft Co redirects them, so the filter below drops them there.
    { url: `${base}/3d-printed-return-gifts`, ...page("/3d-printed-return-gifts"), ...hints("monthly", 0.8) },
    { url: `${base}/bulk-3d-miniatures`, ...page("/bulk-3d-miniatures"), ...hints("monthly", 0.7) },
    { url: `${base}/employee-award-mementos`, ...page("/employee-award-mementos"), ...hints("monthly", 0.7) },
    { url: `${base}/custom-anime-figurine`, ...page("/custom-anime-figurine"), ...hints("monthly", 0.7) },
    { url: `${base}/cake-topper`, ...page("/cake-topper"), ...hints("monthly", 0.7) },
    { url: `${base}/custom-bobblehead`, ...page("/custom-bobblehead"), ...hints("monthly", 0.7) },
    { url: `${base}/3d-miniature-with-bike-or-car`, ...page("/3d-miniature-with-bike-or-car"), ...hints("monthly", 0.7) },
    // Yours3D's gym and travel pages (New Year plan, 8 Dec 2026); Sparky3D Craft Co redirects them, so the filter below drops them there.
    { url: `${base}${GYM_PATH}`, ...page(GYM_PATH), ...hints("monthly", 0.7) },
    { url: `${base}${TRAVEL_PATH}`, ...page(TRAVEL_PATH), ...hints("monthly", 0.7) },
    { url: `${base}/3d-printing-service`, ...page("/3d-printing-service"), ...hints("monthly", 0.8) },
    // Yours3D's name plate page (keyword plan, 7 Dec 2026); Sparky3D Craft Co redirects it, so the filter below drops it there.
    { url: `${base}${NAME_PLATE_PATH}`, ...page(NAME_PLATE_PATH), ...hints("monthly", 0.7) },
    { url: `${base}/send-gift-to-india`, ...page("/send-gift-to-india"), ...hints("monthly", 0.7) },
    { url: `${base}/gifts`, ...page("/gifts"), ...hints("monthly", 0.7) },
    // Each shop lists its own guides (Yours3D has guides Sparky3D Craft Co does not, e.g. /gifts/engagement).
    ...(yours
      ? GIFT_GUIDES.map((g) => {
          // A guide that shows real print photos (its `showcase` product is in the catalog) lists them for Google Images.
          const prints = g.showcase && products.some((p) => p.id === g.showcase) ? images(showcaseFor(g.showcase).map((s) => s.print)) : [];
          return { url: `${base}/gifts/${g.slug}`, ...page(`/gifts/${g.slug}`), ...(prints.length ? { images: prints } : {}) };
        })
      : SPARKY_GIFT_GUIDES.map((g) => ({ url: `${base}/gifts/${g.slug}`, ...page(`/gifts/${g.slug}`), ...hints("monthly", 0.7) }))),
    // Yours3D's guide hub and articles (compete plan, 7 Dec 2026); Sparky3D Craft Co redirects them, so the filter below drops them there.
    { url: `${base}${GUIDES_PATH}`, ...page(GUIDES_PATH), ...hints("monthly", 0.7) },
    ...GUIDE_SLUGS.map((slug) => ({ url: `${base}${guidePath(slug)}`, ...page(guidePath(slug)), ...hints("monthly", 0.7) })),
    { url: `${base}/reviews`, ...page("/reviews"), ...hints("weekly", 0.6) },
    { url: `${base}/about`, ...page("/about"), ...hints("monthly", 0.5) },
    ...(yours ? [{ url: `${base}/faq`, ...page("/faq"), ...hints("monthly", 0.6) }] : []),
    { url: `${base}/contact`, ...hints("monthly", 0.5) },
    ...policies.map((p) => ({
      url: `${base}/${p.slug}`,
      ...lastModified(latestDate([policyDates?.[p.slug]?.updatedAt])),
      ...hints("yearly", 0.3),
    })),
    { url: `${base}/privacy`, ...hints("yearly", 0.2) },
  ];
  // Sparky3D Craft Co leaves out pages that still share Yours3D's text.
  // Real videos (lib/videos.ts, 18 Dec 2026): each has a watch page, and the pages that show it list it too.
  const videos = siteVideos();
  if (videos.length) all.push({ url: `${base}${VIDEOS_PATH}`, ...lastModified(latestDate(videos.map((v) => new Date(v.uploadDate)))), images: videos.map((v) => abs(v.poster)) });
  all.push(
    ...videos.map((v) => ({
      url: `${base}${videoPagePath(v)}`,
      ...lastModified(new Date(v.uploadDate)),
      videos: sitemapVideos([v], base),
      images: [abs(v.poster)],
    })),
  );
  for (const e of all) {
    const shown = videosForPage(new URL(e.url).pathname);
    if (shown.length && !e.videos) e.videos = sitemapVideos(shown, base);
  }
  return all.filter((e) => !sparkyNoindex(new URL(e.url).pathname));
}
