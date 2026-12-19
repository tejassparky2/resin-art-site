import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import Link from "next/link";
import { ArrowRight, ChevronRight, Sparkles } from "lucide-react";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { PanIndiaDeliveryStrip } from "@/components/site/pan-india-strip";
import { RecentOrdersGallery, type RecentOrderCard } from "@/components/site/recent-orders-gallery";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listGalleryForDisplay, listProducts } from "@/lib/data/site";
import { responsive } from "@/lib/img";
import { absolute, breadcrumbLd, galleryImageLd, jsonLd } from "@/lib/structured-data";
import { galleryAlt } from "@/lib/meta-text";
import { isSparky } from "@/lib/theme";
import { panIndiaCities } from "@/lib/pan-india-proof";
import { entryPrices, figurineFrom } from "@/lib/site-types";
import { storedImageSizes } from "@/lib/storage";
import { cn, formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST_MS = 5.5 * 60 * 60 * 1000;
/** "Nov 2026" in India time (fixed names, so the server and browser agree). */
const monthOf = (d: Date) => {
  const ist = new Date(d.getTime() + IST_MS);
  return `${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
};

export async function generateMetadata(): Promise<Metadata> {
  const items = await listGalleryForDisplay().catch(() => []);
  return withShareCard({
    title: "Recent Orders: Real 3D Miniatures We Made",
    description:
      "Real finished 3D printed miniatures from recent orders: couples, solo figures, families and pets, made from a photo in Bengaluru and delivered across India.",
    alternates: { canonical: "/recent-orders" },
    // An empty page is thin content: keep it out of Google until the first piece is added.
    ...(items.length === 0 ? { robots: { index: false, follow: true } } : {}),
  }, "/recent-orders");
}

/**
 * Real finished pieces from recent orders (owner, 10 Nov 2026): fresh,
 * unique content with real photos, which Google Images and AI assistants can
 * cite. Filled from Admin → Gallery or an order's "Add to Recent orders";
 * customers' pieces only with their OK.
 */
export default async function RecentOrders() {
  const [items, settings, products] = await Promise.all([listGalleryForDisplay(), getSettings(), listProducts()]);
  const brand = settings.brandName;
  const where = settings.city || "Bengaluru";
  const from = figurineFrom(products);
  // People start at the Solo price; a pet-only piece can start lower, and then both are named.
  const entry = entryPrices(products);
  // Real photo sizes for the masonry grid, so nothing jumps while photos load.
  const sizes = await storedImageSizes(items.map((g) => g.imageUrl));
  const productName = new Map(products.map((p) => [p.id, p.name]));
  // Descriptive alt text and photo credit are Yours3D's (round 2, 7 Dec 2026); Sparky3D Craft Co keeps its own.
  const yours = !isSparky();
  // Show city proof only when >= 3 distinct real cities are tagged on gallery items (Round 2 Exp 4).
  const proofCities = panIndiaCities(items);
  const cards: RecentOrderCard[] = items.map((g) => {
    const name = g.productId ? (productName.get(g.productId) ?? null) : null;
    const img = responsive(g.imageUrl, "(min-width: 640px) 33vw, 50vw", 480, 960);
    const dim = sizes.get(g.imageUrl);
    return {
      id: g.id,
      imageUrl: g.imageUrl,
      src: img.src,
      srcSet: img.srcSet,
      sizesAttr: img.sizes,
      width: dim?.width,
      height: dim?.height,
      alt: yours ? galleryAlt(g, productName) : [g.title || name || "Custom 3D printed miniature", g.city && `made for a customer in ${g.city}`].filter(Boolean).join(", "),
      title: g.title,
      caption: g.caption,
      city: g.city,
      monthLabel: monthOf(g.createdAt),
      productId: g.productId,
      productName: name,
    };
  });

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Recent orders", path: "/recent-orders" },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "ImageGallery",
      name: `Recent orders · ${brand}`,
      url: absolute("/recent-orders"),
      associatedMedia: items.slice(0, 40).map((g) => yours ? galleryImageLd({
        imageUrl: g.imageUrl,
        name: galleryAlt(g, productName),
        caption: [g.caption, g.city && `Delivered to ${g.city}`].filter(Boolean).join(" · ") || undefined,
        createdAt: g.createdAt,
        brand,
        ...sizes.get(g.imageUrl),
      }) : ({
        "@type": "ImageObject",
        contentUrl: absolute(g.imageUrl),
        name: g.title || "Custom 3D printed miniature",
        ...(g.caption || g.city ? { caption: [g.caption, g.city && `Delivered to ${g.city}`].filter(Boolean).join(" · ") } : {}),
        datePublished: g.createdAt.toISOString().slice(0, 10),
      })),
    },
  ];

  return (
    <article className="pb-24 sm:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-5xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">Recent orders</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">Recent orders: real 3D miniatures we&apos;ve made</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid="recent-summary">
            Every photo on this page is a real finished piece, 3D printed from a photo in {where}: no renders, no stock images.
            The colours are printed in, not painted
            {entry.person && entry.pet
              ? `; figures of people start at ${formatInr(entry.person)} and pets at ${formatInr(entry.pet)}, with free delivery across India and a free name base`
              : from
                ? `, and a single figure starts at ${formatInr(from)} with free delivery across India and a free name base`
                : ""}
            .
            {proofCities ? ` Recent pieces went to ${proofCities.slice(0, 6).map((c) => c.city).join(", ")}.` : ""}
          </p>
          <div className="mt-7">
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> Get your free preview <ArrowRight />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 pt-12 sm:px-6">
        <PanIndiaDeliveryStrip items={items} showLink={false} className="mb-8" />
        {items.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-border bg-surface px-6 py-14 text-center text-muted-foreground">
            The first pieces are on their way. Meanwhile, see real <Link href="/3d-miniature-from-photo" className="font-semibold text-primary underline underline-offset-2">photo → design → print</Link> examples.
          </p>
        ) : (
          <RecentOrdersGallery items={cards} />
        )}

        <section className="mt-12">
          <h2 className="text-lg font-semibold">Next</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/products" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">All products &amp; prices</Link></li>
            <li><Link href="/3d-miniature-from-photo" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">How a 3D miniature is made</Link></li>
            <li><Link href="/gifts" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">3D miniature gift ideas</Link></li>
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I saw your recent orders and want a custom 3D miniature from my photo."
      />
    </article>
  );
}
