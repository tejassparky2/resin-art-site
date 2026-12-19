import type { Metadata } from "next";
import { PageVideos } from "@/components/site/site-video";
import { pageUpdatedAt } from "@/lib/page-dates";
import { ShortAnswer } from "@/components/site/short-answer";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { PanIndiaDeliveryStrip } from "@/components/site/pan-india-strip";
import { fromPhotoAnswer } from "@/lib/answer-blocks";
import { SparkyHowMade, sparkyGuideMetadata } from "@/components/site/sparky-guides";
import { isSparky } from "@/lib/theme";
import Link from "next/link";
import { ArrowRight, Camera, CheckCircle2, ChevronRight, Package, Palette, Sparkles, Truck } from "lucide-react";
import { Showcase } from "@/components/site/showcase";
import { buttonClass } from "@/components/ui/button";
import { getPublishedPolicies, getSettings, listProducts, listPublicGallery } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { GIFT_GUIDES } from "@/lib/gifts";
import { fullShowcaseSets } from "@/lib/showcase";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { entryPrices, lowestFigurinePrice, startingPrice } from "@/lib/site-types";
import { cn, formatInr, withInches } from "@/lib/utils";
import { fitDescription, withShareCard } from "@/lib/seo";

export const dynamic = "force-dynamic";

const YOURS_META: Metadata = {
  title: "Custom 3D Miniature from Photo: How It Works",
  description:
    "How a custom 3D miniature is made from your photo: free AI design preview, your approval, 3D printing in coloured filament, photos before shipping, delivery across India. Sizes, prices and photo tips.",
  alternates: { canonical: "/3d-miniature-from-photo" },
};

const STEPS = [
  { icon: Camera, title: "Send a photo", text: "A clear photo of the person, couple, family or pet. Old photos and phone pictures are fine as long as the faces are visible." },
  { icon: Sparkles, title: "See a free design preview", text: "The design studio shows your miniature in two styles (stylized and realistic) in about two minutes. Previews are free." },
  { icon: Palette, title: "Refine and approve", text: "Ask for changes to outfits, colours, pose or expression. Printing starts only after you approve the final design and pay in full." },
  { icon: Package, title: "3D printed in coloured filament", text: "Your figure is printed layer by layer on an FDM 3D printer in coloured PLA+ filament. It stands on a free black name base." },
  { icon: Truck, title: "Photos, then delivery", text: "You get photos of the finished piece before it ships, then it's delivered free to your door anywhere in India." },
];

const PHOTO_TIPS = [
  "Face clearly visible and in focus, with no sunglasses and not turned far away.",
  "Good, even light (daylight near a window works well).",
  "For a full-body figure, a full-length photo helps; if you only have a close-up, we'll design the body and outfit with you.",
  "For couples and groups, one photo together keeps your pose; separate photos work too.",
  "Patterned clothes are turned into solid colours, because fine prints don't 3D print cleanly at this size.",
];

/**
 * Pillar guide for "3D miniature from photo" — the phrase Indian shoppers use
 * (alongside "figurine" and "3D statue from photo"). Facts, sizes, prices and
 * timings come from the live catalog and settings.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return sparkyGuideMetadata("/3d-miniature-from-photo");
  // Its own share card, so a shared link doesn't show the home page's title (GEO audit, 2 Dec 2026).
  return withShareCard(YOURS_META, "/3d-miniature-from-photo");
}

export default async function MiniatureGuide() {
  if (isSparky()) return <SparkyHowMade />;
  const [products, settings, policies, gallery] = await Promise.all([
    listProducts(),
    getSettings(),
    getPublishedPolicies().catch(() => []),
    listPublicGallery().catch(() => []),
  ]);
  const window = arrivalWindow(settings);
  const rows = products.flatMap((p) => p.sizes.filter((z) => z.priceInr).map((z) => ({ product: p.name, id: p.id, size: withInches(z.label), price: z.priceInr! })));
  const refund = policies.some((p) => p.slug === "refund-policy");

  const minFigurine = lowestFigurinePrice(products);
  const entry = entryPrices(products);
  const coupleProduct = products.find((p) => p.id === "couple-figurine");
  const coupleFrom = coupleProduct ? startingPrice(coupleProduct) : null;
  const city = settings.city || "Bengaluru";
  const faqs = [
    {
      question: "How much does a custom 3D miniature cost?",
      answer: minFigurine
        ? `A figurine starts at ${formatInr(minFigurine)} and depends on the product and size (see the table on this page). The design preview is free, delivery across India is free, and the name base is included.`
        : "Prices depend on the product and size and are shown on each product page. The design preview is free.",
    },
    {
      question: "How long does it take?",
      answer: window
        ? `Typically ${window.minDays}–${window.maxDays} days from ordering to delivery: about ${settings.designDays} ${settings.designDays === 1 ? "day" : "days"} to approve the design, ${settings.productionDaysMin}–${settings.productionDaysMax} days to print and finish, and ${settings.deliveryDaysMin}–${settings.deliveryDaysMax} days for the courier.`
        : "It depends on the design and your location. The product page shows the current estimate.",
    },
    {
      question: "Is it 3D printed or hand-made?",
      answer: "It's 3D printed (FDM) in coloured filament from a design approved by you. Fine horizontal layer lines are a natural part of the process.",
    },
    {
      question: "Can I see it before it's made?",
      answer: "Yes. You see a free AI design preview, can ask for changes, and printing begins only after you approve the design and pay in full. You also receive photos of the finished piece before shipping.",
    },
    ...(refund
      ? [{ question: "What if I'm not happy?", answer: "Every piece is made to order, so please read our Refund & Cancellation Policy (linked below). It explains refunds before shipping and what happens with damaged items." }]
      : []),
    {
      question: "Can you make it in anime style?",
      answer: "Yes. Upload your photo in the studio and ask for anime style; you'll see a free preview first. See the custom anime figurine page for ideas.",
    },
    {
      question: "Is a 3D miniature the same as a 3D statue, a 3D selfie or a replica doll?",
      // 7 Dec 2026: "doll", "replica", "photo statue" and "statue maker" are searched in India (Google autocomplete) and were on no page.
      answer: "Yes: \"3D miniature\", \"3D statue from a photo\", \"3D photo statue\", \"3D figurine\", \"3D selfie\", \"mini me figurine\", \"replica doll\" and \"mini-me\" all describe the same thing, a small multi-colour 3D printed model of a real person made from a photo. If you are looking for a 3D statue maker or a 3D miniature maker online, this is what we make.",
    },
    {
      question: "Where are you located, and do you deliver near me?",
      answer: `${settings.brandName} designs and prints in ${settings.city || "Bengaluru"} and delivers free to any address in India. Bengaluru orders usually arrive sooner than the rest of the country.`,
    },
    {
      // Owner, 2 Dec 2026: sizes up to 15 inches on request, priced per design.
      question: "Can you make it bigger than 20 cm?",
      answer: "Yes. Beyond our XL size (20 cm), bigger pieces, up to 15 inches (about 38 cm), are made on request. Ask in the design chat or on WhatsApp and we'll tell you the price for your design.",
    },
    {
      question: "Photo se 3D statue ya 3D murti kaise banwayein?",
      answer: "Bas ek clear photo bhejiye (face saaf dikhna chahiye). Studio aapko free design preview dikhayega, aap changes bol sakte hain, aur approve karne ke baad hi hum print karte hain. Delivery poore India mein free hai.",
    },
  ];

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "3D miniature from photo", path: "/3d-miniature-from-photo" },
    ]),
    faqLd(faqs),
    guidePageLd({ name: "3D miniature from your photo: how it's made", description: fitDescription(YOURS_META.description!), path: "/3d-miniature-from-photo", products, dateModified: pageUpdatedAt("/3d-miniature-from-photo") }),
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
            <span className="text-gold-light">3D miniature from photo</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">3D miniature from your photo: how it&apos;s made</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80">
            A custom 3D miniature (also called a 3D figurine or 3D statue from a photo) is a small, multi-colour model of a real person, couple, family or pet,
            designed from a photo and 3D printed. This page covers how {settings.brandName} makes one, what it costs, how long it takes and which photos work best.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> Get a free preview <ArrowRight />
            </Link>
            <Link href="/3d-miniature-price-in-india" className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
              See all prices
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <ShortAnswer answer={fromPhotoAnswer({ brand: settings.brandName, city, products, window })} />
        <PanIndiaDeliveryStrip items={gallery} />
        <section>
          <h2 className="text-2xl font-semibold">How it works, step by step</h2>
          <ol className="mt-5 space-y-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 rounded-3xl border border-border bg-surface p-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-gold">
                  <s.icon className="size-5" />
                </span>
                <div>
                  <h3 className="font-bold">
                    {i + 1}. {s.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <Showcase sets={fullShowcaseSets()} heading="Real examples: the photo, the design preview, the finished print" />

        <PageVideos path="/3d-miniature-from-photo" />

        {rows.length > 0 && (
          <section>
            <h2 className="text-2xl font-semibold">Sizes and prices</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Heights are for the figure; every figurine also stands on a free 3–4 cm black base with your text (keychains and name piggy banks don&apos;t use a display base). Delivery across India is free.
            </p>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="bg-muted text-xs tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3 text-right">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {rows.map((r) => (
                    <tr key={`${r.id}-${r.size}`}>
                      <td className="px-4 py-3 font-semibold">
                        <Link href={`/products/${r.id}`} className="hover:underline">{r.product}</Link>
                      </td>
                      <td className="px-4 py-3">{r.size}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatInr(r.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section>
          <h2 className="text-2xl font-semibold">Which photos work best</h2>
          <ul className="mt-4 space-y-2">
            {PHOTO_TIPS.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {t}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="text-xl font-semibold">Materials, finish and care</h2>
          <ul className="mt-3 space-y-2 text-[15px] text-muted-foreground">
            <li>• FDM 3D printed in coloured filament. The colour is in the filament itself, not painted on, so it&apos;s washable and won&apos;t peel the way hand painting can.</li>
            <li>• Fine horizontal layer lines are natural to 3D printing and part of the handmade-by-machine look.</li>
            <li>• Details are kept sturdy: very thin chains, straps or wisps of hair are made thicker or left out so nothing snaps.</li>
            <li>• Keep it out of direct sun and heat (like a car dashboard), and dust it with a soft, dry brush.</li>
          </ul>
        </section>

        <section id="hinglish" data-testid="hinglish-guide" className="rounded-3xl border border-border bg-surface p-6 sm:p-7">
          <p className="text-xs font-semibold tracking-wider text-accent uppercase">Hinglish guide · All-India delivery</p>
          <h2 className="mt-1 text-2xl font-semibold">Photo se 3D miniature kaise banwayein?</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
            Agar aap apne partner, parents, friend ya pet ki photo se custom 3D miniature ya 3D statue banwana chahte hain, toh {settings.brandName} ka process bilkul simple hai, aur delivery poore India mein free hai.
          </p>
          <ol className="mt-4 space-y-2.5 text-[15px] leading-relaxed text-foreground">
            <li>
              <span className="font-semibold">1. Clear photo upload karein aur free AI preview dekhein:</span>{" "}
              Studio mein aisi photo bhejein jisme face saaf dikhe. Pehle free AI design preview milta hai. Uske baad kapdon ke rang, pose ya expression mein changes karwa sakte hain.
            </li>
            <li>
              <span className="font-semibold">2. Design approve aur full payment ke baad hi print:</span>{" "}
              Jab aap final design approve karke full payment kar dete hain (split payment nahi hota), tabhi printing shuru hoti hai.
            </li>
            <li>
              <span className="font-semibold">3. Multi-colour PLA+ 3D print (no paint, no resin):</span>{" "}
              Har piece {city} mein coloured PLA+ filament se FDM 3D print hota hai. Rang filament ke andar hote hain, paint ya resin nahi. Har figurine ke saath free 3–4 cm black name base (naam/message white mein, emoji colour mein) milta hai.
            </li>
            <li>
              <span className="font-semibold">4. Price, photos aur free delivery across India:</span>{" "}
              {entry.person ? `Solo figurine ${formatInr(entry.person)} se shuru` : "Prices catalog aur size ke hisaab se hain"}
              {coupleFrom ? `, couple figurine ${formatInr(coupleFrom)} se` : ""}
              {entry.pet ? `, aur pet miniature ${formatInr(entry.pet)} se shuru` : ""}.
              {" "}Shipping se pehle finished miniature ke photos WhatsApp par milte hain.
              {window
                ? ` Poore India mein delivery free hai, aam taur par ${window.minDays}–${window.maxDays} din mein (aksar jaldi bhi; Bengaluru mein 5–6 din).`
                : " Poore India mein delivery free hai."}
              {" "}20 cm se bade pieces (15 inch / lagbhag 38 cm tak) request par bante hain.
            </li>
          </ol>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/studio" className={buttonClass("primary", "sm")}>
              <Sparkles className="size-4" /> Photo upload karein (free preview)
            </Link>
            <Link href="/3d-miniature-price-calculator" className={buttonClass("outline", "sm")}>
              Exact price calculate karein <ArrowRight className="size-4" />
            </Link>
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
          {refund && (
            <p className="mt-3 text-sm">
              <Link href="/refund-policy" className="font-semibold text-accent underline">Refund &amp; Cancellation Policy</Link>
            </p>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold">Gift ideas</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {GIFT_GUIDES.map((g) => (
              <li key={g.slug}>
                <Link href={`/gifts/${g.slug}`} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                  {g.name}
                </Link>
              </li>
            ))}
            {[
              ["/custom-anime-figurine", "Anime-style figurine"],
              ["/custom-bobblehead", "Bobblehead style"],
              ["/cake-topper", "Wedding cake topper"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I'd like a custom 3D miniature from my photo."
      />
    </article>
  );
}
