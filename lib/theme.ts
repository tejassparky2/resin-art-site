/**
 * Which look this deployment wears. The same code runs two independent shops:
 * yours3dindia.com (default) and sparky3dcraft.tech (SITE_THEME=sparky in
 * /etc/sparky3d/app.env). Read at request time, so one build serves both.
 */
export type SiteTheme = "yours3d" | "sparky";

export function siteTheme(): SiteTheme {
  return process.env.SITE_THEME === "sparky" ? "sparky" : "yours3d";
}

export const isSparky = () => siteTheme() === "sparky";

/**
 * Pages Sparky3D Craft Co does not have. On the Sparky site each one
 * redirects (308) to the closest Sparky page and is left out of the sitemap
 * and llms.txt. Only "recent orders" for now: it shows finished pieces, and
 * Sparky's own photos aren't in yet. Every other page (gift guides, prices,
 * how it's made, buying guide, style pages, home, catalog…) has Sparky's
 * own wording (components/site/sparky-*.tsx, lib/sparky-gifts.ts), so the
 * two shops never share text.
 */
const SPARKY_REMOVED: [prefix: string, to: string][] = [
  ["/recent-orders", "/products"],
  ["/send-gift-to-india", "/products"],
  // Yours3D's reviews page (Dec 2026); Sparky3D Craft Co shows its reviews on its home and product pages.
  ["/reviews", "/"],
  // Yours3D's bulk and return-gift pages (bulk plan, 3 Dec 2026); Sparky3D Craft Co has its own corporate page.
  ["/3d-printed-return-gifts", "/corporate-gifts"],
  ["/bulk-3d-miniatures", "/corporate-gifts"],
  ["/employee-award-mementos", "/corporate-gifts"],
  // Yours3D's person + bike/car landing page (SEO Exp 3, 7 Dec 2026).
  ["/3d-miniature-with-bike-or-car", "/products"],
  // Yours3D's live price & delivery calculator (Round 2 Exp 3, 7 Dec 2026).
  ["/3d-miniature-price-calculator", "/3d-miniature-price-in-india"],
  // Yours3D's name plate page (keyword plan, 7 Dec 2026).
  ["/3d-printed-name-plate", "/3d-printing-service"],
  // Yours3D's guide articles (compete plan, 7 Dec 2026); Sparky3D Craft Co has its own buying guide.
  ["/guides", "/3d-miniature-comparison"],
  // Yours3D's gym mini-me and travel figurine pages (New Year plan, 8 Dec 2026).
  ["/gym-fitness-figurine", "/products"],
  ["/travel-figurine", "/products"],
];

function removedTarget(pathname: string): string | null {
  const hit = SPARKY_REMOVED.find(([p]) => pathname === p || pathname.startsWith(`${p}/`));
  return hit ? hit[1] : null;
}

/** True for pages that don't exist on the Sparky site (sitemap, llms.txt, robots header). */
export function sparkyNoindex(pathname: string): boolean {
  return isSparky() && removedTarget(pathname) !== null;
}

/**
 * Old Shopify links of the Sparky3D Craft Co store (still asked for by
 * Google, Bing and AI crawlers) → the matching page today. Sparky only.
 */
const SPARKY_OLD_LINKS: Record<string, string> = {
  "/collections/all": "/products",
  "/collections/customized-idols": "/products/religious-models",
  "/products/raghavendra-swamy": "/products/religious-models",
  "/products/rayaru-with-brundavana": "/products/religious-models",
  "/products/rayara-ring-special-offer": "/products/religious-models",
  "/products/rayara-mantrakshate-ring": "/products/religious-models",
  "/products/krishna-rayaru": "/products/religious-models",
  "/products/vene-rayaru": "/products/religious-models",
  "/products/cute-little-bene-krishna": "/products/religious-models",
  "/products/shiva-shadow-lamp": "/products/custom-model",
  "/products/customized-lithophane-lamp": "/products/custom-model",
};

export function sparkyOldLink(pathname: string): string | null {
  if (!isSparky()) return null;
  const path = pathname.replace(/\/+$/, "") || "/";
  return SPARKY_OLD_LINKS[path] ?? removedTarget(path);
}
