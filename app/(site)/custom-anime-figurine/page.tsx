import type { Metadata } from "next";
import { pageUpdatedAt } from "@/lib/page-dates";
import { ShortAnswer } from "@/components/site/short-answer";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { UploadToStudio } from "@/components/site/upload-to-studio";
import { animeAnswer } from "@/lib/answer-blocks";
import { FactsTable } from "@/components/site/style-landing";
import { fitDescription, withShareCard } from "@/lib/seo";
import { SparkyStyle, sparkyGuideMetadata } from "@/components/site/sparky-guides";
import { isSparky } from "@/lib/theme";
import { localize, localizeMetadata } from "@/lib/localize";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronRight, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { bobbleheadPriceRows } from "@/lib/landing-meta";
import { startingPrice } from "@/lib/site-types";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { cn, formatInr, withInches } from "@/lib/utils";

export const dynamic = "force-dynamic";

const META: Metadata = {
  title: "Custom Anime Figurine of You from a Photo",
  description:
    "Turn yourself, your partner or a friend into a custom anime-style figurine from one photo. Free preview, made in Bengaluru, free delivery across India.",
  alternates: { canonical: "/custom-anime-figurine" },
};

/**
 * "Custom anime figurine" searches. Owner-confirmed (1 Nov 2026): anime-style
 * figures of people from their photo, same sizes and prices as the Solo and
 * Couple figurines. No original characters; no named characters.
 */

export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return sparkyGuideMetadata("/custom-anime-figurine");
  return withShareCard(localizeMetadata(META, (await getSettings()).city), "/custom-anime-figurine");
}

export default async function AnimeFigurine() {
  if (isSparky()) return <SparkyStyle style="anime" />;
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const solo = products.find((p) => p.id === "solo-figurine");
  const couple = products.find((p) => p.id === "couple-figurine");
  const soloFrom = solo ? startingPrice(solo) : null;
  const coupleFrom = couple ? startingPrice(couple) : null;
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  const priceRows = bobbleheadPriceRows(products);

  const steps = [
    { title: "Upload one clear photo", text: "A front-facing photo where the face is easy to see. Phone photos are fine." },
    { title: "Ask for anime style", text: "Type “make it anime style” in the design chat, plus hair, outfit, expression, a pose or a chunky prop." },
    { title: "See a free preview", text: "The studio shows your design in about two minutes. Ask for changes until you like it; previews are free." },
    { title: "Order your size", text: "Pick the size, add your name or a message for the free base, and pay securely." },
    { title: "Printed and delivered", text: `We 3D print it in multiple colours in ${city}, send you photos, then deliver it free anywhere in India.` },
  ];

  const ideas = [
    { title: "Anime couple figurine", text: "The two of you as anime characters, with your names on the base: a gift for anniversaries, Valentine's Day or a wedding." },
    { title: "You with your hobby", text: "Your own face and outfit in an anime-style pose with a sturdy prop like a guitar, cricket bat, helmet or laptop (original designs, no trademarked logos)." },
    { title: "Birthday mini-me", text: "Your friend, sibling or partner in anime style, holding something they love." },
    { title: "Pick the details", text: "Hair colour, eye style, outfit and expression can all be changed in the preview before anything is printed." },
  ];

  const faqs = [
    {
      question: "Can you make me look like an anime character?",
      answer:
        "Yes. Upload your photo in the design studio and ask for anime style. You'll see a free preview of you as an anime-style figure, and you can ask for changes to the hair, eyes, outfit or pose before you order.",
    },
    {
      question: "How much does a custom anime figurine cost?",
      answer: `It costs the same as our other figurines${soloFrom ? `: a single person from ${formatInr(soloFrom)}` : ""}${coupleFrom ? ` and a couple from ${formatInr(coupleFrom)}` : ""}. The design preview, the name base and delivery across India are free.`,
    },
    {
      question: "How long does it take?",
      answer: window
        ? `Ordered today, it typically arrives in ${window.minDays}–${window.maxDays} days (by ${formatDay(window.to)}): about a day to approve the design, then printing, then the courier.`
        : "It's made to order: you approve the design, we print it, then it ships across India.",
    },
    {
      question: "Is it painted?",
      answer: "No. It's 3D printed in multi-colour PLA+ filament, so the colour is part of the material. It's washable and won't peel. Very fine details and patterns are simplified into solid colours so they print cleanly.",
    },
    {
      question: "Can you make two people together?",
      answer: "Yes. Choose the couple figurine and upload a photo of both of you (or two separate photos). Ask for anime style in the chat.",
    },
    {
      question: "Do you deliver all over India?",
      answer: "Yes, delivery is free to any address in India.",
    },
  ];

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Custom anime figurine", path: "/custom-anime-figurine" },
    ]),
    faqLd(faqs),
    guidePageLd({ name: "Turn yourself into a custom anime figurine", description: fitDescription(META.description!), path: "/custom-anime-figurine", products, about: ["solo-figurine", "couple-figurine"], dateModified: pageUpdatedAt("/custom-anime-figurine") }),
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
            <span className="text-gold-light">Custom anime figurine</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">Turn yourself into a custom anime figurine</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid="anime-summary">
            {settings.brandName} makes custom anime-style figurines of real people from one photo: you, your partner or a friend, 3D printed in multiple colours in {city}.
            {soloFrom ? ` A single figure starts at ${formatInr(soloFrom)}` : ""}
            {coupleFrom ? `, a couple at ${formatInr(coupleFrom)}` : ""}
            {soloFrom || coupleFrom ? ", with free delivery across India and a free name base." : " Free delivery across India and a free name base."} You see a free design preview and approve it before we print.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio?product=solo-figurine" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> Make me an anime figurine <ArrowRight />
            </Link>
            <Link href="/studio?product=couple-figurine" className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
              Anime couple figurine
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <UploadToStudio productId="solo-figurine" />
        <ShortAnswer answer={animeAnswer({ brand: settings.brandName, city, products, window })} />
        {priceRows.length > 0 && (
          <section>
            <h2 className="text-2xl font-semibold">Sizes and prices</h2>
            <p className="mt-2 text-[15px] text-muted-foreground">
              Anime-style figurines cost the same as our solo and couple figurines. Heights are for the figure; the free name base adds 3–4 cm, and delivery across India is included.
            </p>
            <div className="mt-4">
              <FactsTable
                testId="anime-prices"
                caption="Custom anime figurine prices by size, solo and couple"
                head={["Size", "Solo (1 person)", "Couple (2 people)"]}
                rows={priceRows.map((r) => [withInches(r.label), r.solo ? formatInr(r.solo) : "Ask us", r.couple ? formatInr(r.couple) : "Ask us"])}
              />
            </div>
          </section>
        )}
        <section>
          <h2 className="text-2xl font-semibold">How it works</h2>
          <ol className="mt-4 space-y-3">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3 rounded-2xl border border-border bg-surface p-4">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-gold">{i + 1}</span>
                <span>
                  <span className="font-semibold">{s.title}.</span> <span className="text-muted-foreground">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Ideas</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {ideas.map((idea) => (
              <div key={idea.title} className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
                <h3 className="font-bold">{idea.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{idea.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="text-xl font-semibold">What you get</h2>
          <ul className="mt-3 space-y-2">
            {[
              "A design made from your photo, with a free preview and changes until you're happy",
              "Multi-colour 3D print, with every colour coming from the filament",
              "A free black base with your name or message",
              "Photos of the finished piece before it ships",
              "Free delivery to any address in India",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {t}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-3 text-sm">
            {solo && (
              <Link href="/products/solo-figurine" className="font-semibold text-accent underline">
                Solo figurine sizes and prices
              </Link>
            )}
            {couple && (
              <Link href="/products/couple-figurine" className="font-semibold text-accent underline">
                Couple figurine sizes and prices
              </Link>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Questions</h2>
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
          <h2 className="text-lg font-semibold">Also</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/3d-miniature-from-photo" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">How a 3D miniature is made</Link></li>
            <li><Link href="/3d-miniature-price-in-india" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Prices in India</Link></li>
            <li><Link href="/gifts/for-couples" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Gifts for couples</Link></li>
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio?product=solo-figurine"
        whatsapp={settings.whatsapp}
        waText="Hi! I'd like a custom anime-style figurine from my photo."
      />
    </article>
  );
}
