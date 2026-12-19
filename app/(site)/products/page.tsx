import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { isSparky } from "@/lib/theme";
import { localCity } from "@/lib/city";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Sparkles } from "lucide-react";
import { ProductCard } from "@/components/site/product-card";
import { buttonClass } from "@/components/ui/button";
import { ratingsByProduct } from "@/lib/data/reviews";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { priceClause } from "@/lib/meta-text";
import { breadcrumbLd, collectionPageLd, jsonLd } from "@/lib/structured-data";
import { productAliases } from "@/lib/product-aliases";

export const dynamic = "force-dynamic";

const META: Metadata = {
  title: "Custom 3D Miniatures from Photo in India: Sizes & Prices",
  description:
    "Custom 3D printed miniatures from your photo: solo, couple, family, pet and devotional. Every size and price, free preview and free delivery across India.",
  alternates: { canonical: "/products" },
};

export async function generateMetadata(): Promise<Metadata> {
  if (!isSparky()) return withShareCard(META, "/products");
  const { brandName, city } = await getSettings();
  const c = localCity(city);
  return {
    title: `Catalog — 3D Figures from Your Photo, Printed in ${c.name}`,
    description: `Everything ${brandName} prints: solo and couple figures, devotional figures and custom 3D models. Sizes, prices and a free preview, with free delivery from ${c.name} across India.`,
    alternates: { canonical: "/products" },
  };
}

export default async function CatalogPage() {
  const [products, ratings, settings] = await Promise.all([listProducts(), ratingsByProduct(), getSettings()]);
  const sparky = isSparky();
  // People and pets start at different prices (live catalog), so the intro names both when they differ.
  const prices = priceClause(products);
  const arrives = arrivalWindow(settings);
  // Yours3D: the catalog as a CollectionPage + ItemList of the product pages (audit 1 Dec 2026).
  const ld = sparky
    ? null
    : [
        collectionPageLd({
          name: typeof META.title === "string" ? META.title : "Catalog",
          description: String(META.description ?? ""),
          path: "/products",
          items: products.map((p) => ({ name: p.name, path: `/products/${p.id}` })),
        }),
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Catalog", path: "/products" },
        ]),
      ];
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
      {ld && products.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />}
      <div className="y3d-reveal text-center">
        <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Catalog</p>
        <h1 className="mx-auto mt-2 max-w-2xl text-3xl font-semibold text-balance sm:text-4xl">
          {sparky ? "Everything we print" : "Custom 3D miniatures & figurines from your photo"}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-muted-foreground">
          {sparky
            ? "Open any piece for its sizes and prices. When you're ready, send a photo and we'll show you a free preview."
            : `Made from your photo in coloured PLA+ filament (no paint)${prices ? `, ${prices}` : ""}. Free AI design preview before we print and free delivery across India.`}
        </p>
        {/* Yours3D: the category names marketplaces file these under (keyword plan, 7 Dec 2026). */}
        {!sparky && (
          <p className="mx-auto mt-3 max-w-xl text-sm text-pretty text-muted-foreground" data-testid="catalog-categories">
            Shop 3D figurines and showpieces, idols and murtis, keychains and bag tags, piggy banks (gullak) and home decor: personalised and customised
            gifts, 3D printed from your photo or your name.
          </p>
        )}
        {!sparky && (
          <div className="mt-5 flex flex-col items-center gap-3">
            <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-xs font-medium text-muted-foreground sm:text-sm" data-testid="catalog-facts">
              <li className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-mint" /> Free preview first</li>
              <li className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-mint" /> Free black name base</li>
              <li className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-mint" /> Free India delivery</li>
              {arrives && (
                <li className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="size-4 text-mint" /> Arrives {formatDay(arrives.from)} – {formatDay(arrives.to)}
                </li>
              )}
            </ul>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Link href="/studio" className={buttonClass("primary", "sm")}>
                <Sparkles className="size-4" /> Upload a photo for a free preview <ArrowRight className="size-4" />
              </Link>
              <Link href="/3d-miniature-from-photo" className={buttonClass("outline", "sm")}>
                How it&apos;s made
              </Link>
            </div>
          </div>
        )}
      </div>
      {products.length === 0 ? (
        <div className="mt-12 text-center">
          <p className="text-muted-foreground">New products are on their way. Start a design and we&apos;ll help you.</p>
          <Link href="/studio" className={`${buttonClass("primary", "md")} mt-6`}>Start designing</Link>
        </div>
      ) : (
        <div data-product-grid className="mt-10 grid scroll-mt-24 gap-5 sm:mt-12 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {products.map((p, i) => (
            <ProductCard key={p.id} product={p} index={i} rating={ratings.get(p.id)} />
          ))}
        </div>
      )}
      {/* Yours3D: the other names people search for each product (owner, 7 Dec 2026). */}
      {!sparky && products.some((p) => productAliases(p.id).length > 0) && (
        <section className="mt-12 border-t border-border pt-8" data-testid="catalog-aliases">
          <h2 className="text-lg font-semibold">Other names for our products</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
            {products
              .filter((p) => productAliases(p.id).length > 0)
              .map((p) => (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="font-semibold text-foreground underline underline-offset-4">{p.name}</Link>
                  {": "}
                  {productAliases(p.id).join(", ")}
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}
