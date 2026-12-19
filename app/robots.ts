import type { MetadataRoute } from "next";
import { isSparky } from "@/lib/theme";

// Generated per request so the sitemap line uses the live SITE_URL (a build
// has no SITE_URL, which left the Sitemap: line out of robots.txt).
export const dynamic = "force-dynamic";

/** Paths no crawler needs: admin, APIs, private design chats and order pages, and the per-browser cart/designs/images. */
const ROBOTS_DISALLOW = ["/admin", "/api/", "/s/", "/order/", "/chats", "/images", "/cart"];
/**
 * Yours3D (audit 19 Dec 2026): /chats, /images and /cart carry <meta name="robots" content="noindex">,
 * but Google can't read that tag on a page it is told not to crawl, so a linked URL could still be listed
 * without a description. Let them be crawled; the noindex keeps them out.
 */
const YOURS_DISALLOW = ["/admin", "/api/", "/s/", "/order/"];

/**
 * Search engines and AI search crawlers (Googlebot, Bingbot — which feeds
 * ChatGPT search — OAI-SearchBot, PerplexityBot…) may crawl the public site.
 * Product and gallery photos live under /api/files/ and must stay crawlable
 * for Google Images and shopping results (that Allow is longer than
 * "Disallow: /api/", so it wins); customers' own photos and designs are
 * served with X-Robots-Tag: noindex.
 *
 * Yours3D (audit 1 Dec 2026): no "Allow: /" (everything not disallowed is
 * already allowed, and some parsers read it as overriding the Disallows) and
 * no "Host:" line (not a standard directive; Google ignores it). Sparky3D
 * Craft Co keeps its file unchanged.
 */
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  if (isSparky()) {
    return {
      rules: { userAgent: "*", allow: ["/", "/api/files/"], disallow: ROBOTS_DISALLOW },
      sitemap: `${base}/sitemap.xml`,
      host: base,
    };
  }
  return {
    rules: { userAgent: "*", allow: ["/api/files/"], disallow: YOURS_DISALLOW },
    sitemap: `${base}/sitemap.xml`,
  };
}
