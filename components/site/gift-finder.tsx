import Link from "next/link";
import { ArrowUpRight, Flame, Gem, Heart, PawPrint, Smile, Sparkles, Users, Wand2 } from "lucide-react";
import { GIFT_GUIDES } from "@/lib/gifts";
import { cn } from "@/lib/utils";
import { sizedSrc } from "@/lib/img";

/**
 * "Who's it for?" — people shop gifts by person and occasion, not by product
 * name, so the home page starts there and each tile lands on the right piece.
 * Tiles only link to products that exist; otherwise they fall back sensibly.
 */
type Tile = {
  title: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Product ids to try, in order; the first one in the catalog wins. */
  want: string[];
  fallback: string;
  tone: string;
  /** A landing page that answers this tile better than a product page (it links on to the product). */
  page?: string;
};

const TILES: Tile[] = [
  { title: "Your partner", hint: "Anniversaries & surprises", icon: Heart, want: ["couple-figurine"], fallback: "/products", tone: "from-[#2a1416] to-[#6b2636]" },
  { title: "Mom & Dad", hint: "Their story, on the shelf", icon: Users, want: ["couple-figurine", "family-figurine"], fallback: "/products", tone: "from-[#17181c] to-[#3d3e45]" },
  { title: "A best friend", hint: "Birthdays & farewells", icon: Smile, want: ["solo-figurine"], fallback: "/products", tone: "from-[#14241d] to-[#2f5243]" },
  { title: "Yourself", hint: "Your desk buddy", icon: Sparkles, want: ["solo-figurine"], fallback: "/products", tone: "from-[#2b2416] to-[#6a5428]" },
  { title: "A wedding", hint: "Cake toppers & couple gifts", icon: Gem, want: ["couple-figurine"], fallback: "/products", tone: "from-[#3b0f12] to-[#8a1f24]", page: "/cake-topper" },
  { title: "Your pet", hint: "Dogs, cats & other pets", icon: PawPrint, want: ["pet-figurine"], fallback: "/gifts/pet-miniature", tone: "from-[#141c2a] to-[#2d4262]" },
  { title: "Your mandir", hint: "Devotional pieces", icon: Flame, want: ["religious-models"], fallback: "/products", tone: "from-[#36190a] to-[#8a4a12]" },
  { title: "Something custom", hint: "Mascots, trophies, props", icon: Wand2, want: ["custom-model"], fallback: "/studio", tone: "from-[#211a2e] to-[#4b3866]" },
];

export function GiftFinder({ products }: { products: { id: string; imageUrl: string | null }[] }) {
  const byId = new Map(products.map((p) => [p.id, p]));
  return (
    <section id="gifts" className="scroll-mt-20 border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
        <div className="y3d-reveal text-center">
          <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Gift finder</p>
          <h2 className="mx-auto mt-2 max-w-2xl text-3xl font-semibold text-balance sm:text-4xl">Who&apos;s it for?</h2>
          <p className="mt-3 text-sm text-muted-foreground">Tap one and we&apos;ll show you the piece that fits.</p>
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-4 sm:gap-4" data-testid="gift-finder">
          {TILES.map((t, i) => {
            const product = t.want.map((id) => byId.get(id)).find(Boolean);
            const href = t.page ?? (product ? `/products/${product.id}` : t.fallback);
            return (
              <li key={t.title} style={{ "--i": i % 4 } as React.CSSProperties} className="y3d-reveal">
                <Link
                  href={href}
                  className={cn(
                    "y3d-gift-tile group relative flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-white shadow-[var(--shadow-soft)] transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)] active:scale-[0.98] sm:aspect-square sm:p-5",
                    t.tone,
                  )}
                >
                  {/* soft light + gold rim for depth */}
                  <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgb(255_255_255/0.16),transparent_55%)]" />
                  <span aria-hidden="true" className="absolute inset-0 rounded-3xl ring-1 ring-gold/25 ring-inset" />
                  <span className="y3d-gift-icon absolute top-4 left-4 flex size-11 items-center justify-center rounded-2xl bg-black/30 text-gold-light ring-1 ring-white/10 sm:top-5 sm:left-5">
                    <t.icon className="size-5" />
                  </span>
                  {product?.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sizedSrc(product.imageUrl, 160)}
                      alt=""
                      loading="lazy"
                      className="absolute top-3 right-3 size-14 rounded-full object-cover ring-2 ring-gold/60 transition duration-500 group-hover:scale-110 sm:size-16"
                    />
                  )}
                  <span className="relative font-display text-lg leading-tight font-semibold sm:text-xl">{t.title}</span>
                  <span className="relative mt-0.5 text-xs text-white/75">{t.hint}</span>
                  <span className="relative mt-3 inline-flex size-8 items-center justify-center self-end rounded-full bg-gold text-primary transition group-hover:rotate-45">
                    <ArrowUpRight className="size-4" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        {/* Keyword links from the home page to every gift guide (owner, 10 Nov 2026: "make our SEO stronger"). */}
        <nav aria-label="3D miniature gift ideas" className="mt-10 text-center" data-testid="home-gift-guides">
          <h3 className="text-base font-semibold">3D miniature gift ideas by person and occasion</h3>
          <ul className="mt-3 flex flex-wrap justify-center gap-2">
            {GIFT_GUIDES.map((g) => (
              <li key={g.slug}>
                <Link href={`/gifts/${g.slug}`} className="inline-flex rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium hover:border-primary hover:text-primary">
                  {g.name}
                </Link>
              </li>
            ))}
            {[
              { href: "/custom-bobblehead", label: "Custom bobblehead" },
              { href: "/cake-topper", label: "Cake topper" },
              { href: "/custom-anime-figurine", label: "Custom anime figurine" },
              { href: "/3d-miniature-with-bike-or-car", label: "Miniature with bike or car" },
              { href: "/gym-fitness-figurine", label: "Gym & fitness mini-me" },
              { href: "/travel-figurine", label: "Travel & honeymoon figurine" },
              { href: "/3d-printed-return-gifts", label: "3D printed return gifts" },
              { href: "/bulk-3d-miniatures", label: "Bulk 3D miniatures" },
              { href: "/employee-award-mementos", label: "Employee award mementos" },
              { href: "/3d-miniature-price-in-india", label: "3D miniature prices in India" },
              { href: "/3d-miniature-comparison", label: "PLA+ vs hand-painted & resin" },
            ].map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium hover:border-primary hover:text-primary">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/send-gift-to-india" className="inline-flex rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium hover:border-primary hover:text-primary">
                Send gift to India from abroad
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </section>
  );
}
