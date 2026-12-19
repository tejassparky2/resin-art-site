import type { Metadata } from "next";
import { fitDescription, withShareCard } from "@/lib/seo";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GIFT_GUIDES } from "@/lib/gifts";
import { SPARKY_GIFT_GUIDES } from "@/lib/sparky-gifts";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { ChevronRight } from "lucide-react";
import { ShortAnswer } from "@/components/site/short-answer";
import { Showcase } from "@/components/site/showcase";
import { showcaseFor } from "@/lib/showcase";
import { DeliveryAcrossIndia } from "@/components/site/delivery-india";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { giftsAnswer } from "@/lib/answer-blocks";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { GIFTS_HUB_H1, GIFTS_HUB_TITLE, giftsHubDescription, giftsHubFaqs, groupGuides } from "@/lib/gifts-hub";
import { pageUpdatedAt } from "@/lib/page-dates";
import { guideProductLinks } from "@/lib/search-links";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { siteBase } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

const YOURS_TITLE = "3D Miniature Gifts India: By Occasion";
const YOURS_DESC = fitDescription(
  "Personalised 3D miniature gifts from your photo for anniversaries, weddings, birthdays, parents, couples and pets. Free preview and free delivery in India.",
);

export async function generateMetadata(): Promise<Metadata> {
  if (isSparky())
    return {
      title: "Gift Ideas in Delhi NCR — 3D Figures from Your Photo",
      description:
        "Stuck on a gift? Sparky3D's occasion guides: anniversaries, shaadis, birthdays, parents, pets, farewells and festivals, each with design ideas and a safe order date.",
      alternates: { canonical: "/gifts" },
    };
  // The page for "3D miniature gifts" (SEO + GEO plan, 7 Dec 2026); the price is read from the catalog.
  const products = await listProducts().catch(() => []);
  return withShareCard({ title: GIFTS_HUB_TITLE, description: giftsHubDescription(products), alternates: { canonical: "/gifts" } }, "/gifts");
}

export default async function GiftsIndex() {
  if (isSparky()) return <SparkyGifts />;
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const city = settings.city || "Bengaluru";
  const window = arrivalWindow(settings);
  const facts = { brand: settings.brandName, city, products, window };
  const faqs = giftsHubFaqs(facts);
  const groups = groupGuides(GIFT_GUIDES);
  const base = siteBase();
  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Gift ideas", path: "/gifts" },
    ]),
    faqLd(faqs),
    guidePageLd({ name: GIFTS_HUB_H1, description: giftsHubDescription(products), path: "/gifts", products, dateModified: pageUpdatedAt("/gifts") }),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "3D miniature gift guides",
      itemListElement: groups.flatMap((g) => g.guides).map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: `${base}/gifts/${g.slug}` })),
    },
  ].filter(Boolean);
  // The pieces themselves, in search words (lib/search-links.ts).
  const pieces = guideProductLinks(["couple-figurine", "solo-figurine", "family-figurine", "pet-figurine", "custom-keychains"], products.map((p) => p.id));
  return (
    <div className="mx-auto max-w-4xl px-4 pt-12 pb-24 sm:px-6 sm:pb-16 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Gift ideas</p>
      <h1 className="mt-2 text-4xl font-semibold text-balance">{GIFTS_HUB_H1}</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground" data-testid="gifts-intro">
        A personalised miniature gift is one they can&apos;t buy anywhere else: a small 3D printed figure of them, made from a photo. Pick who it&apos;s for or the occasion, and each guide gives ideas, design tips and how far ahead to order.
      </p>
      <div className="mt-8">
        <ShortAnswer answer={giftsAnswer(facts)} />
      </div>
      {groups.map((group) => (
        <section key={group.title} className="mt-12">
          <h2 className="text-2xl font-semibold">{group.title}</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {group.guides.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/gifts/${g.slug}`}
                  className="group flex h-full flex-col rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
                >
                  <h3 className="text-xl font-semibold">{g.name}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground">{g.metaDescription}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-accent group-hover:gap-2">
                    Read the guide <ArrowRight className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {/* Real prints (18 Dec 2026): the gifts people actually received, so the hub isn't only links. */}
      <Showcase
        className="mt-12"
        sets={[...showcaseFor("couple-figurine").slice(0, 1), ...showcaseFor("family-figurine"), ...showcaseFor("solo-figurine")]}
        heading="Real gifts we have made: the photo, the design, the finished print"
      />
      {pieces.length > 0 && (
        <section className="mt-12 rounded-3xl border border-border bg-surface p-6" data-testid="gifts-pieces">
          <h2 className="text-xl font-semibold">Already know what you want?</h2>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {pieces.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="font-semibold text-accent underline underline-offset-4">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/custom-bobblehead" className="font-semibold text-accent underline underline-offset-4">
                Custom bobblehead from a photo
              </Link>
            </li>
            <li>
              <Link href="/cake-topper" className="font-semibold text-accent underline underline-offset-4">
                Cake topper from a photo
              </Link>
            </li>
            <li>
              <Link href="/3d-miniature-with-bike-or-car" className="font-semibold text-accent underline underline-offset-4">
                3D miniature with bike or car
              </Link>
            </li>
            <li>
              <Link href="/gym-fitness-figurine" className="font-semibold text-accent underline underline-offset-4">
                Gym &amp; fitness mini-me figurine
              </Link>
            </li>
            <li>
              <Link href="/travel-figurine" className="font-semibold text-accent underline underline-offset-4">
                Travel &amp; honeymoon figurine
              </Link>
            </li>
            <li>
              <Link href="/custom-anime-figurine" className="font-semibold text-accent underline underline-offset-4">
                Custom anime figurine
              </Link>
            </li>
            <li>
              <Link href="/3d-printed-return-gifts" className="font-semibold text-accent underline underline-offset-4">
                3D printed return gifts
              </Link>
            </li>
            <li>
              <Link href="/bulk-3d-miniatures" className="font-semibold text-accent underline underline-offset-4">
                Bulk 3D miniatures for groups
              </Link>
            </li>
            <li>
              <Link href="/send-gift-to-india" className="font-semibold text-accent underline underline-offset-4">
                Send a gift to India from abroad
              </Link>
            </li>
            <li>
              <Link href="/3d-miniature-price-calculator" className="font-semibold text-accent underline underline-offset-4">
                3D miniature price &amp; delivery calculator
              </Link>
            </li>
            {/* All-India lift (14 Dec 2026): the customer-question guides. */}
            <li>
              <Link href="/guides" className="font-semibold text-accent underline underline-offset-4">
                Guides: sizes, styles, what you can change, what happens after you order
              </Link>
            </li>
          </ul>
        </section>
      )}
      <DeliveryAcrossIndia facts={{ brand: settings.brandName, city, window }} className="mt-12" />
      <section className="mt-12">
        <h2 className="text-2xl font-semibold">Questions about 3D miniature gifts</h2>
        <div className="mt-4 space-y-3">
          {faqs.map((f) => (
            <details key={f.question} className="group rounded-2xl border border-border bg-background px-5 open:bg-surface">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                {f.question}
                <ChevronRight className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-90" />
              </summary>
              <p className="pb-5 text-sm leading-relaxed text-muted-foreground">{f.answer}</p>
            </details>
          ))}
        </div>
      </section>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I'm looking for a custom 3D miniature gift from a photo."
      />
    </div>
  );
}

function SparkyGifts() {
  const ld = breadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Gift ideas", path: "/gifts" },
  ]);
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="border-b-[3px] border-[#0a0a0a] bg-[var(--orange)]">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 md:py-16">
          <p className="inline-block bg-[#0a0a0a] px-2.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-[var(--orange)] uppercase">Gift ideas</p>
          <h1 className="mt-4 text-4xl text-balance sm:text-6xl">Who are you gifting? Pick the occasion.</h1>
          <p className="mt-5 max-w-2xl text-lg text-[#1a1a1a]">
            Every guide has design ideas, lines for the base and the last safe day to order. Each figure is made from your own photo, so it&apos;s a gift nobody else can buy.
          </p>
        </div>
      </header>
      <ul className="mx-auto grid max-w-5xl gap-5 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        {SPARKY_GIFT_GUIDES.map((g) => (
          <li key={g.slug}>
            <Link href={`/gifts/${g.slug}`} className="group flex h-full flex-col border-[3px] border-[#0a0a0a] bg-white p-5 shadow-[5px_5px_0_#0a0a0a] transition hover:-translate-y-0.5">
              <h2 className="text-xl">{g.name}</h2>
              <p className="mt-2 flex-1 text-sm text-[#2a2a2a]">{g.h1}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-extrabold group-hover:gap-2">
                Open the guide <ArrowRight className="size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
