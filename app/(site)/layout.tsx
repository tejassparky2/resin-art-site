import { CartSync } from "@/components/site/cart-sync";
import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import Link from "next/link";
import { getPublishedPolicies, getSettings, listGallery, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { formatDay, occasionBanner, upcomingOccasions } from "@/lib/occasions";
import { isSparky } from "@/lib/theme";
import { localCity, localPagePath } from "@/lib/city";
import { headerNavLinks } from "@/lib/nav";
import { jsonLd, orgRefLd } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const [settings, gallery, policies, catalog] = await Promise.all([
    getSettings(),
    listGallery(),
    getPublishedPolicies(),
    // Yours3D footer: product links in search words (SEO + GEO plan, 7 Dec 2026). Sparky3D Craft Co doesn't use them.
    isSparky() ? Promise.resolve([]) : listProducts().catch(() => []),
  ]);
  // No hand-written banner? Show the next gifting cut-off, computed from the delivery settings so it never goes stale.
  const occasion = settings.announcement ? null : upcomingOccasions(arrivalWindow(settings))[0];
  // Each shop gets its own header menu (Yours3D links the national pillar & bobbleheads; Sparky3D stays unchanged).
  const local = localPagePath(settings.city);
  const navLinks = headerNavLinks({
    hasGallery: gallery.length > 0,
    localPage: local,
    localCityName: local ? localCity(settings.city).name : undefined,
  });
  return (
    <>
      {/* Yours3D: the shop's "@id" on every page, so products and guides that point to it resolve (GEO audit, 2 Dec 2026). */}
      {!isSparky() && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(orgRefLd(settings)) }} />}
      {settings.announcement ? (
        <div className="bg-foreground px-4 py-2 text-center text-sm font-medium text-background">
          {settings.announcement}
        </div>
      ) : (
        occasion && (
          <Link href={occasion.href} className="block bg-foreground px-4 py-2 text-center text-sm font-medium text-background hover:underline" data-testid="occasion-bar">
            🎁 {isSparky() ? `${occasion.name}: order by ${formatDay(occasion.orderBy)} to have it in time` : occasionBanner(occasion)} →
          </Link>
        )
      )}
      <CartSync />
      <SiteHeader brandName={settings.brandName} hasGallery={gallery.length > 0} links={navLinks} sparky={isSparky()} />
      <main className="flex-1">{children}</main>
      <SiteFooter settings={settings} policies={policies.map((p) => ({ slug: p.slug, title: p.title }))} productIds={catalog.map((p) => p.id)} />
    </>
  );
}
