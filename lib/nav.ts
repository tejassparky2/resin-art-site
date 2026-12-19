import { isSparky } from "@/lib/theme";

export type NavLink = { href: string; label: string };

/**
 * Header navigation links.
 * - Yours3D (Round 2 all-India SEO, 7 Dec 2026): "How it works" points to the national
 *   pillar (/3d-miniature-from-photo) and "Bobbleheads" (/custom-bobblehead) gets site-wide
 *   top-nav visibility.
 * - Sparky3D Craft Co: keeps its own unchanged menu.
 */
export function headerNavLinks(opts: { hasGallery: boolean; localPage?: string | null; localCityName?: string }): NavLink[] {
  if (isSparky()) {
    return [
      { href: "/products", label: "Catalog" },
      { href: "/gifts", label: "Gift ideas" },
      { href: "/3d-printing-service", label: "3D printing" },
      { href: "/corporate-gifts", label: "Corporate" },
      ...(opts.localPage && opts.localCityName ? [{ href: opts.localPage, label: opts.localCityName }] : []),
      { href: "/#how", label: "How it works" },
      { href: "/#faq", label: "FAQ" },
    ];
  }
  return [
    { href: "/products", label: "Catalog" },
    { href: "/gifts", label: "Gift ideas" },
    { href: "/custom-bobblehead", label: "Bobbleheads" },
    { href: "/3d-miniature-price-in-india", label: "Prices" },
    { href: "/corporate-gifts", label: "Corporate" },
    { href: "/3d-miniature-from-photo", label: "How it works" },
    ...(opts.hasGallery ? [{ href: "/recent-orders", label: "Recent orders" }] : []),
    { href: "/#faq", label: "FAQ" },
  ];
}
