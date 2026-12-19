import type { Metadata } from "next";
import { pageShareMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, Sparkles } from "lucide-react";
import { ReviewForm } from "@/components/site/review-form";
import { RatingBreakdown, RatingLine, ReviewCard } from "@/components/site/reviews";
import { buttonClass } from "@/components/ui/button";
import { listApprovedReviews, ratingCounts, ratingSummary } from "@/lib/data/reviews";
import { getPublishedPolicies, getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { DAMAGE_TOPIC, policyLinesAbout, reviewsDescription, reviewsSummary, reviewsTitle } from "@/lib/reviews-page";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { breadcrumbLd, jsonLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

/** Every approved review is shown; the table is small, and this cap only guards the page size. */
const MAX_REVIEWS = 500;

export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  const [settings, totals] = await Promise.all([getSettings().catch(() => DEFAULT_SETTINGS), ratingSummary().catch(() => ({ count: 0, average: 0 }))]);
  const title = reviewsTitle(settings.brandName);
  const description = reviewsDescription(totals, settings.brandName, settings.city || "Bengaluru");
  return {
    // The brand is already in the title, so the layout's "· brand" ending is left off.
    title: { absolute: title },
    description,
    alternates: { canonical: "/reviews" },
    ...pageShareMeta({ title, description, url: "/reviews", siteName: settings.brandName }),
  };
}

/**
 * /reviews (plan B7, Dec 2026): the page that answers "is it genuine?".
 * Every approved review from the reviews table, read live with the live
 * count, then plain answers from settings and the published refund policy.
 * Nothing here is typed in as a fact: with an empty table it says there are
 * no reviews yet. Yours3D only; Sparky3D Craft Co has no such page.
 */
export default async function ReviewsPage() {
  if (isSparky()) notFound();
  const [settings, reviews, totals, products, policies, starCounts] = await Promise.all([
    getSettings(),
    listApprovedReviews({ limit: MAX_REVIEWS }),
    ratingSummary(),
    listProducts({ includeInactive: true }).catch(() => []),
    getPublishedPolicies().catch(() => []),
    ratingCounts().catch(() => [0, 0, 0, 0, 0]),
  ]);
  const brand = settings.brandName;
  const city = settings.city || "Bengaluru";
  const productNames = new Map(products.map((p) => [p.id, p.name]));
  const window = arrivalWindow(settings);
  const refund = policies.find((p) => p.slug === "refund-policy");
  const damageLines = policyLinesAbout(refund?.body, DAMAGE_TOPIC);

  const answers: { q: string; a: React.ReactNode }[] = [
    {
      q: `Who runs ${brand}?`,
      a: (
        <>
          {settings.founderName
            ? `${brand} is run by ${settings.founderName} from ${settings.address || city}. ${settings.founderName} designs each piece from your photo, prints it, checks it and answers your WhatsApp messages personally.`
            : `${brand} is a 3D printing studio in ${city}.`}
          {settings.legalName ? ` The seller is ${settings.legalName}${settings.registrationNo ? ` (${settings.registrationNo})` : ""}.` : ""}{" "}
          <Link href="/about" className="font-semibold text-accent underline underline-offset-4">
            About us
          </Link>
        </>
      ),
    },
    {
      q: "Where is it made?",
      a: `Every piece is designed and 3D printed in ${city}, one at a time. It is printed in multi-colour PLA+: the colours are in the filament, not painted on. Delivery across India is free${window ? `, and orders usually arrive in ${window.minDays}–${window.maxDays} days from the order date` : ""}.`,
    },
    {
      q: "How do the preview and approval work?",
      a: "You upload a photo in the design studio and see a free design preview. You can ask for changes until it looks right. Nothing is printed until you approve the design.",
    },
    {
      q: "How does payment work?",
      a: "You approve the design and pay in full; only then do we start printing. Before the piece ships, we send you photos of the finished print.",
    },
    {
      q: "What happens if a piece arrives damaged?",
      a: damageLines.length ? (
        <>
          Our refund policy says:
          <span className="mt-2 block space-y-1.5 border-l-2 border-gold pl-3 text-foreground" data-testid="damage-policy">
            {damageLines.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </span>
          <Link href="/refund-policy" className="mt-2 inline-block font-semibold text-accent underline underline-offset-4">
            Read the full Refund &amp; Cancellation Policy
          </Link>
        </>
      ) : refund ? (
        <>
          The terms are on our{" "}
          <Link href="/refund-policy" className="font-semibold text-accent underline underline-offset-4">
            Refund &amp; Cancellation Policy
          </Link>{" "}
          page. To report a problem, reach us through the{" "}
          <Link href="/contact" className="font-semibold text-accent underline underline-offset-4">
            Contact page
          </Link>{" "}
          with your order number.
        </>
      ) : (
        <>
          Reach us through the{" "}
          <Link href="/contact" className="font-semibold text-accent underline underline-offset-4">
            Contact page
          </Link>{" "}
          with your order number and photos of the piece.
        </>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 md:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbLd([{ name: "Home", path: "/" }, { name: "Reviews", path: "/reviews" }])) }}
      />
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <ChevronRight className="size-3" />
        <span>Reviews</span>
      </nav>
      <h1 className="mt-3 text-4xl font-semibold text-balance">{brand} reviews: real customers, real prints</h1>
      <p className="mt-4 max-w-3xl text-[17px] leading-relaxed text-muted-foreground" data-testid="reviews-summary">
        {reviewsSummary(totals, brand)}
      </p>
      {totals.count > 0 && (
        <div className="mt-3" data-testid="reviews-count">
          <RatingLine average={totals.average} count={totals.count} />
        </div>
      )}
      <RatingBreakdown counts={starCounts} className="mt-6 max-w-md" />

      {reviews.length > 0 ? (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="reviews-list">
          {reviews.map((r) => (
            <li key={r.id} className="flex">
              {/* The card shows the stars, the month, the words, the name, the city and the product, as stored. */}
              <ReviewCard review={r} brandName={brand} productName={r.productId ? productNames.get(r.productId) : undefined} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-8 rounded-3xl border border-border bg-surface p-6" data-testid="reviews-empty">
          <p className="font-semibold">Be the first to review us.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ordered from {brand}? Tell others how your piece turned out, using the form at the bottom of this page. Until then, you can see{" "}
            <Link href="/recent-orders" className="font-semibold text-accent underline underline-offset-4">
              photos of pieces we&apos;ve made
            </Link>
            .
          </p>
        </div>
      )}

      <section className="mt-14" data-testid="reviews-answers">
        <h2 className="text-2xl font-semibold">Is {brand} genuine? Plain answers</h2>
        <dl className="mt-5 divide-y divide-border rounded-3xl border border-border bg-surface">
          {answers.map((x) => (
            <div key={x.q} className="px-5 py-4">
              <dt className="font-semibold">{x.q}</dt>
              <dd className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{x.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12 flex flex-col gap-3 sm:flex-row">
        <Link href="/studio" className={buttonClass("primary", "lg")}>
          <Sparkles /> Get a free preview <ArrowRight />
        </Link>
        <Link href="/recent-orders" className={buttonClass("outline", "lg")}>
          See recent orders
        </Link>
      </section>

      <section className="mt-12 max-w-2xl">
        <h2 className="text-2xl font-semibold">Write a review</h2>
        <p className="mt-1 text-sm text-muted-foreground">Ordered from us? Your review is published here after we approve it.</p>
        <div className="mt-4">
          <ReviewForm title={`Review ${brand}`} />
        </div>
      </section>
    </div>
  );
}
