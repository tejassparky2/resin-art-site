import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight } from "lucide-react";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { buildGuides, guidePath, GUIDES_HUB_DESCRIPTION, GUIDES_HUB_H1, GUIDES_HUB_TITLE, GUIDES_PATH } from "@/lib/guides";
import { pageUpdatedAt } from "@/lib/page-dates";
import { withShareCard } from "@/lib/seo";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { breadcrumbLd, guidePageLd, jsonLd, siteBase } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

/**
 * /guides: the hub for Yours3D's factual articles (compete plan, 7 Dec 2026).
 * Content is in lib/guides.ts. Sparky3D Craft Co has no such page (it redirects).
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  return withShareCard({ title: GUIDES_HUB_TITLE, description: GUIDES_HUB_DESCRIPTION, alternates: { canonical: GUIDES_PATH } }, GUIDES_PATH);
}

const ALSO = [
  { href: "/3d-miniature-comparison", label: "Sellers in India compared" },
  { href: "/3d-miniature-price-in-india", label: "3D miniature price in India" },
  { href: "/3d-miniature-from-photo", label: "How a 3D miniature is made" },
  { href: "/gifts", label: "Gift ideas by occasion" },
  { href: "/products", label: "Catalog" },
];

export default async function GuidesHub() {
  if (isSparky()) notFound();
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const guides = buildGuides({ brand: settings.brandName, city: settings.city || "Bengaluru", products, priceList: settings.priceList, window: arrivalWindow(settings) });
  const base = siteBase();
  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Guides", path: GUIDES_PATH },
    ]),
    guidePageLd({ name: GUIDES_HUB_H1, description: GUIDES_HUB_DESCRIPTION, path: GUIDES_PATH, products, about: [], dateModified: pageUpdatedAt(GUIDES_PATH) }),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "3D miniature guides",
      itemListElement: guides.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: `${base}${guidePath(g.slug)}` })),
    },
  ].filter(Boolean);
  return (
    <div className="mx-auto max-w-4xl px-4 pt-12 pb-24 sm:px-6 sm:pb-16 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <ChevronRight className="size-3" />
        <span>Guides</span>
      </nav>
      <h1 className="mt-3 text-4xl font-semibold text-balance">{GUIDES_HUB_H1}</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground" data-testid="guides-intro">
        Short, factual answers to what people ask before ordering a custom 3D miniature (a mini me or 3D statue from a photo) in India. Every price on
        these pages is read from our live catalog, and every delivery time from our delivery settings.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2" data-testid="guides-list">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link href={guidePath(g.slug)} className="flex h-full flex-col rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)] hover:border-primary">
              <span className="font-bold">{g.name}</span>
              <span className="mt-1.5 text-sm text-muted-foreground">{g.blurb}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-accent">
                Read the guide <ArrowRight className="size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <section className="mt-12">
        <h2 className="text-lg font-semibold">Also useful</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {ALSO.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <LandingStickyBar previewHref="/studio" whatsapp={settings.whatsapp} waText="Hi! I'd like a custom 3D miniature from my photo." />
    </div>
  );
}
