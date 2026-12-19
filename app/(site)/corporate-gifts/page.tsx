import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { isSparky } from "@/lib/theme";
import { localCity } from "@/lib/city";
import { SparkyCorporate } from "@/components/site/sparky-pages";
import { localize, localizeMetadata } from "@/lib/localize";
import Link from "next/link";
import { Award, Briefcase, CheckCircle2, ChevronRight, IdCard, MessageCircle, PenLine, Sparkles, Users } from "lucide-react";
import { CorporateForm } from "@/components/site/corporate-form";
import { Showcase } from "@/components/site/showcase";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { BrochureLink, BulkPriceSection } from "@/components/site/bulk-page-parts";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { corporateExtras, corporateTitle } from "@/lib/bulk-pages";
import { liveOrderBy, orderByLine } from "@/lib/occasions";
import { BULK_LONG_MIN_QTY, bulkApproveBy, bulkShipDays, bulkTimingLine, daysUntil } from "@/lib/bulk-timing";
import { formatDay } from "@/lib/delivery";
import { showcaseFor } from "@/lib/showcase";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd, serviceOfferLd } from "@/lib/structured-data";
import { formatInr, waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

const META: Metadata = {
  title: "Corporate Gifts India: 3D Printed Mini-Me Figurines, Name Plates, Trophies in Bulk",
  description:
    "Bulk corporate gifts for teams anywhere in India, made in Bengaluru: mini-me figurines of your team at ₹2,099 each for 10 or more, personalised name plates, pen stands and 3D printed trophies. One photo per person, preview before printing, delivered within 7–10 days (40 or more pieces: about 18–20 days after the designs are approved). Custom packaging with your logo on request.",
  alternates: { canonical: "/corporate-gifts" },
};

/**
 * Corporate / bulk page. The five offerings are the owner's list (26 Oct
 * 2026). Corporate figurine price: ₹2,099 each for 10 or more pieces, from
 * the editable price list (owner, 4 Nov and 12 Nov 2026: "2499 for 10 or
 * more"; lowered to ₹2,099 on 10 Dec 2026 to match the corporate brochure,
 * public/brochures/); under 10 the normal catalog prices apply. Timing (owner, 7 Dec 2026,
 * replacing "7–10 days at any quantity"): up to 39 figurines within 7–10 days,
 * 40 or more about 18–20 days to ship after all designs are approved
 * (lib/bulk-timing.ts). Packaging
 * (owner, 7 Dec 2026): custom packaging on request, including the company logo
 * on the box or card. Other items are quoted. No GST-invoice claim until the
 * GSTIN is in the settings.
 */

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  if (isSparky())
    return {
      title: `Corporate Gifts in ${localCity(s.city).name} — 3D Printed Team Figures, Trophies & Mascots`,
      description: `Bulk corporate gifts from ${s.brandName} in ${localCity(s.city).name}: a 3D figure of every team member, farewell pieces, trophies and mascots. Designs approved before printing, quotes on WhatsApp.`,
      alternates: { canonical: "/corporate-gifts" },
    };
  // Lead with the bulk price (Search Console, 27 Nov 2026: position 2.8, 28 impressions, 0 clicks).
  const { corporateEach, corporateMinQty } = s.priceList;
  // Owner, 7 Dec 2026: "don't limit my business to 1 city", so the title leads with India (ends the Bangalore title test early).
  // Compete plan, 7 Dec 2026: the title was 93 characters and got cut. Now 42, so the whole tag with the brand fits in
  // about 60. "Made in Bangalore" no longer fits; the description still says where pieces are made.
  // Share card only, nothing trimmed.
  return withShareCard(
    localizeMetadata({ ...META, title: corporateTitle(corporateEach, corporateMinQty), description: String(META.description).replace("₹2,099 each for 10 or more", `${formatInr(corporateEach)} each for ${corporateMinQty} or more`) }, s.city),
    "/corporate-gifts",
    { trim: false },
  );
}

export default async function CorporateGifts() {
  const settings = await getSettings();
  if (isSparky()) return <SparkyCorporate s={settings} />;
  // Bulk plan of 3 Dec 2026 (body only; title and description unchanged): prices from the live catalog and price list.
  const products = await listProducts();
  const extras = corporateExtras(products, settings.priceList);
  const L = (t: string) => localize(t, settings.city);
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  const brand = settings.brandName;
  const corporateEach = settings.priceList.corporateEach;
  const corporateMin = settings.priceList.corporateMinQty;
  const corporatePrice = `${formatInr(corporateEach)} each for ${corporateMin} or more`;
  // The New Year cut-off while it can still be met; the block disappears after it. For 40 or more pieces, also the last day
  // to approve every design (about 18–20 days to ship + the slowest courier time from the settings) while it is ahead.
  const newYear = liveOrderBy("new-year", window);
  const bigApproveBy = newYear ? bulkApproveBy(newYear.date, settings.deliveryDaysMax) : null;
  const newYearBig = bigApproveBy && daysUntil(bigApproveBy) >= 0 ? bigApproveBy : null;

  const offerings = [
    { icon: Users, title: "Mini-me figurines of the team", text: "Animated-movie style multi-colour figurines of each person, from one photo each, in your team colours or their everyday look. For year-end, onboarding or farewell gifts." },
    { icon: Sparkles, title: "Bobblehead-style collectibles", text: "Big-head, small-body collectible style of each colleague, on a base with their name or role." },
    { icon: IdCard, title: "Personalised name plates", text: "Desk name plates with the person's name and, if you like, a mini version of them standing on it." },
    { icon: PenLine, title: "Pen stands", text: "A pen stand with the person's mini-me standing on it, for their own desk." },
    { icon: Award, title: "Trophies and awards", text: "3D printed trophies and award pieces for sales contests, annual days, hackathons and long-service awards, with names and dates printed in." },
    { icon: Briefcase, title: "Mascots and custom pieces", text: "Your company mascot, product or logo as a 3D printed piece, from your file or an idea." },
  ];

  const steps = [
    "Tell us what you need, how many and the date (form below or WhatsApp). You get a per-piece quote and a delivery date within one working day.",
    "Want to see the quality first? Order one paid sample of the exact piece before committing to the full quantity.",
    "Share one clear photo per person (a shared folder or WhatsApp works). Names and base text in a simple list.",
    "We design each piece and send previews for approval; changes are free until you approve.",
    L("We print every piece in multiple colours in our Bengaluru studio, photograph them, and deliver to your office or to each person's address anywhere in India."),
  ];

  const faqs = [
    {
      question: "What is the minimum order for corporate gifts?",
      answer: `Corporate figurines are ${corporatePrice} pieces. Smaller orders are welcome too, at the normal catalog prices.`,
    },
    {
      question: "How much do corporate 3D figurines cost?",
      answer: `Corporate mini-me figurines are ${corporatePrice} pieces, with the name base included. Name plates, pen stands, trophies and mascots are quoted per piece on WhatsApp once we know the design, usually within one working day.`,
    },
    {
      question: "How long does a bulk order take?",
      answer: `${bulkTimingLine(window)} Share the photos and names early, and we confirm the date with your quote.`,
    },
    {
      question: "Can we get a sample before the bulk order?",
      answer: "Yes. You can order one paid sample of the exact piece (for example, one team member's mini-me or one trophy) so your team can check the likeness and finish before you confirm the full quantity.",
    },
    {
      question: "Can you add our logo?",
      answer: "Yes, on the base or the trophy, and on the gift box or a card. Very fine logo details are simplified so they print cleanly; you'll see the result in the preview before we print.",
    },
    {
      question: "Can you do custom packaging?",
      answer: "Yes. Custom packaging is available on request, including your company's logo on the gift box or a card. Tell us what you have in mind when you ask for a quote.",
    },
    {
      question: "Do we need a photo of every person?",
      answer: "For mini-me figurines, yes: one clear, front-facing photo per person. For name plates, pen stands and trophies without a figure, just the names.",
    },
    {
      question: "Can you deliver to different cities?",
      answer: "Yes. We can ship the whole order to one office or each piece to the person's home address anywhere in India.",
    },
  ];

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Corporate gifts", path: "/corporate-gifts" },
    ]),
    faqLd(faqs),
    guidePageLd({ name: "Corporate gifts your team will keep on their desk", description: localize(META.description as string, settings.city), path: "/corporate-gifts", products: [] }),
    // Compete plan, 7 Dec 2026: the corporate price as a machine-readable offer (price per piece and minimum, from the price list).
    serviceOfferLd({
      name: "Corporate mini-me figurines of your team",
      serviceType: "Corporate gifts: custom 3D printed mini-me figurines",
      description: `Mini-me figurines of each team member, 3D printed in multiple colours from one photo per person, ${corporatePrice} pieces. Name base and delivery across India included.`,
      path: "/corporate-gifts",
      offers: [{ name: "Corporate mini-me figurine, per person", priceInr: corporateEach, minQty: corporateMin }],
    }),
  ].filter(Boolean);

  return (
    <article className="pb-24 sm:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">Corporate gifts</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">Corporate gifts your team will keep on their desk</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid="corporate-summary">
            {brand} makes bulk corporate gifts in {city}: mini-me figurines of your team (animated-movie style or bobblehead collectible style), personalised name plates, pen stands and 3D printed trophies.
            One photo per person, a preview you approve before printing, multi-colour prints and delivery to your office or to each person anywhere in India.
            {` Corporate figurines are ${corporatePrice} pieces, delivered within ${window ? `${window.minDays}–${window.maxDays}` : "7–10"} days; ${BULK_LONG_MIN_QTY} or more pieces take about ${bulkShipDays()} to ship after the designs are approved.`}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <a href="#quote" className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gold px-6 text-base font-semibold text-primary hover:bg-gold-light">
              Get a quote <ChevronRight className="size-4" />
            </a>
            {settings.whatsapp && (
              <a
                href={waLink(settings.whatsapp, "Hi! We're looking for bulk corporate 3D gifts for our team. Could you share a quick quote?")}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="corporate-hero-whatsapp"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 text-base font-semibold text-primary-foreground hover:bg-white/15"
              >
                <MessageCircle className="size-4" /> Ask for a quote on WhatsApp
              </a>
            )}
            <BrochureLink testId="corporate-brochure" />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <section>
          <h2 className="text-2xl font-semibold">What we make for companies</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {offerings.map((o) => (
              <div key={o.title} className="flex gap-4 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-gold"><o.icon className="size-5" /></span>
                <div>
                  <h3 className="font-bold">{o.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{o.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <BulkPriceSection
          title="What it costs"
          intro={`Team mini-me figurines are ${corporatePrice}. Prices below are from our catalog, with the name base and delivery across India included. Name plates, pen stands, trophies and mascots are quoted per piece.`}
          caption="Corporate gift prices"
          rows={extras.priceRows}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {[extras.budget, extras.joiners].filter((x): x is NonNullable<typeof x> => x !== null).map((x) => (
            <section key={x.id} id={x.id} className="scroll-mt-20 rounded-3xl border border-border bg-surface p-5" data-testid={`corporate-${x.id}`}>
              <h2 className="text-xl font-semibold">{x.title}</h2>
              <p className="mt-2 text-[15px] text-muted-foreground">{x.text}</p>
            </section>
          ))}
        </div>

        {newYear && (
          <section className="rounded-3xl border border-sun/60 bg-sun-soft p-5" data-testid="corporate-new-year">
            <h2 className="text-xl font-semibold">Year-end and New Year gifts</h2>
            <p className="mt-2 text-[15px]">
              <span className="font-semibold">{orderByLine(newYear)}.</span>
              {newYearBig && ` For ${BULK_LONG_MIN_QTY} or more pieces, approve all the designs by ${formatDay(newYearBig)}.`} Send the photos and names early, and add the date in the form or at checkout.
            </p>
          </section>
        )}

        <section id={extras.ways.id} className="scroll-mt-20">
          <h2 className="text-2xl font-semibold">{extras.ways.title}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{extras.ways.text}</p>
        </section>

        <section data-testid="corporate-bulk-links">
          <h2 className="text-2xl font-semibold">More bulk ideas</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              { href: "/employee-award-mementos", title: "Employee award mementos", text: "The winner's own figure on a base with the award name." },
              { href: "/bulk-3d-miniatures", title: "Bulk 3D miniatures", text: "Figures of everyone in a team, club or batch, one photo each." },
              { href: "/3d-printed-return-gifts", title: "3D printed return gifts", text: "Photo keychains for birthdays, weddings and functions." },
            ].map((l) => (
              <Link key={l.href} href={l.href} className="rounded-3xl border border-border bg-surface p-5 hover:border-primary">
                <span className="block font-bold">{l.title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{l.text}</span>
              </Link>
            ))}
          </div>
        </section>

        <Showcase sets={showcaseFor("custom-model").concat(showcaseFor("solo-figurine"))} heading="Real pieces from the studio" />

        <section>
          <h2 className="text-2xl font-semibold">How a bulk order works</h2>
          <ol className="mt-4 space-y-3">
            {steps.map((s, i) => (
              <li key={s} className="flex gap-3 rounded-2xl border border-border bg-surface p-4 text-[15px]">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-gold">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <ul className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
            {[
              L("Made in Bengaluru, no import wait"),
              "Colour printed into the material, not painted",
              "Preview and approval for every piece",
              "Photos of the finished pieces before dispatch",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint" /> {t}</li>
            ))}
          </ul>
        </section>

        <section id="quote" className="scroll-mt-24">
          <h2 className="text-2xl font-semibold">Get a quote</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Tell us roughly what you need; a rough number is fine. We reply within one working day.</p>
          <CorporateForm teamWhatsapp={settings.whatsapp || undefined} page="/corporate-gifts" />
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Questions companies ask</h2>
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
          <h2 className="text-lg font-semibold">Also useful</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/gifts/retirement-farewell" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Retirement &amp; farewell gifts</Link></li>
            <li><Link href="/custom-bobblehead" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Custom bobbleheads</Link></li>
            <li><Link href="/products/custom-keychains" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Custom keychains for teams and events</Link></li>
            <li><Link href="/3d-printing-service" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Custom 3D printing service</Link></li>
            <li><Link href="/3d-miniature-price-in-india" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Prices in India</Link></li>
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I'm enquiring about corporate 3D miniature gifts."
      />
    </article>
  );
}
