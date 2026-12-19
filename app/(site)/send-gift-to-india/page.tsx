import type { Metadata } from "next";
import { pageUpdatedAt } from "@/lib/page-dates";
import { fitDescription, withShareCard } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, ChevronRight, Globe2, MessageCircle, Sparkles } from "lucide-react";
import { ProductCard } from "@/components/site/product-card";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { buttonClass } from "@/components/ui/button";
import { ratingsByProduct } from "@/lib/data/reviews";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { entryPrices, figurineFrom, startingPrice } from "@/lib/site-types";
import { priceClause } from "@/lib/meta-text";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { cn, formatInr, waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

const META: Metadata = {
  title: "3D Miniature Gift to India from Abroad",
  description:
    "Living outside India? Order a custom 3D miniature from your photo, approve the design on WhatsApp from any time zone, and we deliver it free in India.",
  alternates: { canonical: "/send-gift-to-india" },
};

export async function generateMetadata(): Promise<Metadata> {
  return withShareCard(META, "/send-gift-to-india");
}

/**
 * Dedicated page for NRIs and overseas shoppers (US, UK, UAE, Europe, Canada,
 * Singapore, Australia) sending personalised 3D miniatures to family or
 * partners inside India. All delivery is within India — zero international
 * shipping promises.
 */
export default async function SendGiftToIndiaPage() {
  if (isSparky()) notFound();
  const [products, settings, ratings] = await Promise.all([listProducts(), getSettings(), ratingsByProduct()]);
  const window = arrivalWindow(settings);
  const from = figurineFrom(products);
  const entry = entryPrices(products);
  const prices = priceClause(products);
  const featured = products.filter((p) => p.active && startingPrice(p)).slice(0, 3);
  const city = settings.city || "Bengaluru";

  const faqs = [
    {
      question: "Can I order from the US, UK, UAE, Europe or Canada and deliver to India?",
      answer: `Yes. ${settings.brandName} designs and 3D prints every piece in ${city} and delivers free to any address in India: Bengaluru, Mumbai, Delhi NCR, Hyderabad, Chennai, Pune, and Tier-2 cities and towns. Everything from the photo to preview approval happens online or on WhatsApp.`,
    },
    {
      question: "How do I pay from outside India?",
      answer: "Checkout runs securely online through Cashfree (UPI and cards). If an overseas card doesn't go through, message us on WhatsApp and our team will help you complete the order.",
    },
    {
      question: "Will my parents or partner see the price or preview?",
      answer: "No. Your design previews, updates and photos of the finished figurine come only to your WhatsApp. You enter their Indian delivery address at checkout so the surprise stays a surprise.",
    },
    {
      question: "How long does delivery inside India take?",
      answer: window
        ? `Typically ${window.minDays}–${window.maxDays} days in total from ordering to delivery anywhere in India, often sooner (Bengaluru orders usually arrive in 5–6 days). Add the birthday or anniversary date at checkout under "Need it by a date?" and we'll confirm on WhatsApp.`
        : "Usually 7–10 days in total anywhere in India (5–6 days in Bengaluru).",
    },
    {
      question: "How much does a custom 3D miniature cost?",
      answer: entry.person && entry.pet
        ? `Figures of people start at ${formatInr(entry.person)} and pets at ${formatInr(entry.pet)}, with free delivery anywhere in India, a free black name base and a free design preview before we print.`
        : from
        ? `A single figure starts at ${formatInr(from)} with free delivery anywhere in India, a free black name base and a free design preview before we print.`
        : "Prices depend on the product and size. Each product page shows the exact price in rupees.",
    },
  ];

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Send gift to India from abroad", path: "/send-gift-to-india" },
    ]),
    faqLd(faqs),
    guidePageLd({ name: "Send a custom 3D miniature gift to India from abroad", description: fitDescription(META.description!), path: "/send-gift-to-india", products, dateModified: pageUpdatedAt("/send-gift-to-india") }),
  ];

  const reasons = [
    `Made in ${city}, India, so there are no customs delays or international courier costs.`,
    "Approve your free AI design preview and finished print photos on WhatsApp from any time zone.",
    "Free delivery to any PIN code in India, straight to your parents, partner or friends.",
    "Multi-colour PLA+ 3D print with the colours printed in (no paint), on a free personalised name base.",
    "Keep it a complete surprise: all design updates go only to your WhatsApp.",
  ];

  return (
    <article className="pb-24 sm:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">Send gift to India from abroad</span>
          </nav>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold-light">
            <Globe2 className="size-3.5" /> Order from anywhere · Free delivery across India
          </span>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">
            Send a custom 3D miniature gift to India from abroad
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid="nri-summary">
            You can order from the US, UK, UAE, Europe, Canada, Australia or Singapore and send the gift to parents, a partner or friends in India.{" "}
            {settings.brandName} turns your photo into a multi-colour 3D printed miniature in {city}
            {prices ? `, ${prices}` : ""}, with a free design preview approved on WhatsApp and free delivery anywhere in India.
            {window ? ` Order today and it arrives ${formatDay(window.from)} – ${formatDay(window.to)}.` : ""}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> Start a free preview <ArrowRight />
            </Link>
            {settings.whatsapp && (
              <a
                href={waLink(settings.whatsapp, "Hi! I'm ordering from outside India and want to send a custom 3D miniature to an address in India.")}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}
              >
                <MessageCircle /> Ask us on WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <section>
          <h2 className="text-2xl font-semibold">Why NRIs order from {settings.brandName}</h2>
          <ul className="mt-4 space-y-2.5">
            {reasons.map((r) => (
              <li key={r} className="flex items-start gap-2.5 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {r}
              </li>
            ))}
          </ul>
        </section>

        {featured.length > 0 && (
          <section>
            <h2 className="text-2xl font-semibold">Popular gifts sent to India</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              {featured.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} rating={ratings.get(p.id)} />
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="text-2xl font-semibold">Questions from overseas buyers</h2>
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

        <section>
          <h2 className="text-lg font-semibold">Gift guides</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/gifts/for-parents" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Gifts for parents</Link></li>
            <li><Link href="/gifts/anniversary" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Anniversary gifts</Link></li>
            <li><Link href="/gifts/wedding" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Wedding gifts</Link></li>
            <li><Link href="/3d-miniature-price-in-india" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Prices in India</Link></li>
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I'm ordering from outside India and want to send a custom 3D miniature to an address in India."
      />
    </article>
  );
}
