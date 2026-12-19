/**
 * Yours3D: links worded the way people search (SEO + GEO plan, 7 Dec 2026).
 *
 * Search Console showed our own pages competing: "couple 3d miniature" was split
 * between the couple product and the couples gift guide, and "3d miniature" was
 * answered by five different pages, never the home page. Every link to a product
 * said only its catalog name ("Couple figurine"), so nothing told a search engine
 * which page is about "couple 3D miniature". These labels do. Only products that
 * are in the live catalog are linked.
 */
export type SearchLink = { href: string; label: string };

/** Catalog product id → the phrase people search for it. */
const PRODUCT_LABELS: { id: string; label: string }[] = [
  { id: "solo-figurine", label: "Custom 3D figurine of one person" },
  { id: "couple-figurine", label: "Couple 3D miniature" },
  { id: "family-figurine", label: "Family 3D miniature" },
  { id: "pet-figurine", label: "Pet figurine from photo" },
  { id: "religious-models", label: "3D printed idols & murti" },
  { id: "custom-keychains", label: "Photo keychains" },
  { id: "piggy-bank", label: "Piggy bank with name for kids" },
];

/** Product links for the footer (every page). */
export function productSearchLinks(activeIds: Iterable<string>): SearchLink[] {
  const active = new Set(activeIds);
  return PRODUCT_LABELS.filter((p) => active.has(p.id)).map((p) => ({ href: `/products/${p.id}`, label: p.label }));
}

const active = (ids: Iterable<string>, id: string) => new Set(ids).has(id);

/** The home page's "Popular" links: the pages that should rank across India, each named by its search. */
export function homeSearchLinks(activeIds: Iterable<string>): SearchLink[] {
  const products = productSearchLinks(activeIds);
  const product = (id: string) => products.filter((l) => l.href === `/products/${id}`);
  return [
    { href: "/3d-miniature-from-photo", label: "3D miniature from photo" },
    ...product("couple-figurine"),
    ...product("solo-figurine"),
    ...product("family-figurine"),
    ...product("pet-figurine"),
    { href: "/gifts", label: "3D miniature gifts" },
    { href: "/custom-bobblehead", label: "Custom bobblehead" },
    { href: "/cake-topper", label: "Cake topper from photo" },
    ...product("religious-models"),
    { href: "/3d-miniature-price-in-india", label: "3D miniature price in India" },
    // All-India lift (14 Dec 2026): building models (owner: "you can mention buildings") and the guides.
    ...(active(activeIds, "custom-model") ? [{ href: "/products/custom-model", label: "Custom 3D model of a building" }] : []),
    { href: "/guides", label: "3D miniature guides" },
  ];
}

/**
 * A gift guide's text link to the product it sells, in search words. The couple
 * guides send "couple 3D miniature" to the couple product, so the guides keep
 * the gift searches and the product owns the product search.
 */
const GUIDE_PRODUCT_LABELS: Record<string, string> = {
  "couple-figurine": "Couple 3D miniature: sizes and prices",
  "solo-figurine": "3D miniature of one person: sizes and prices",
  "family-figurine": "Family 3D miniature: sizes and prices",
  "pet-figurine": "Pet figurine from photo: sizes and prices",
  "religious-models": "3D printed idols and murti: sizes and prices",
  "custom-keychains": "Photo keychains: prices for one and for bulk",
};

export function guideProductLinks(productIds: string[], activeIds: Iterable<string>): SearchLink[] {
  const active = new Set(activeIds);
  return productIds
    .filter((id) => active.has(id) && GUIDE_PRODUCT_LABELS[id])
    .map((id) => ({ href: `/products/${id}`, label: GUIDE_PRODUCT_LABELS[id] }));
}
