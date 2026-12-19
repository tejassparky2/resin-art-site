import type { Metadata } from "next";
import { pageUpdatedAt } from "@/lib/page-dates";
import { ShortAnswer } from "@/components/site/short-answer";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { comparisonAnswer } from "@/lib/answer-blocks";
import { fitDescription, withShareCard } from "@/lib/seo";
import { SparkyBuyingGuide, sparkyGuideMetadata } from "@/components/site/sparky-guides";
import { isSparky } from "@/lib/theme";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronRight, Sparkles } from "lucide-react";
import { Showcase } from "@/components/site/showcase";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listProducts } from "@/lib/data/site";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { fullShowcaseSets } from "@/lib/showcase";
import { figurineFrom } from "@/lib/site-types";
import { arrivalWindow } from "@/lib/delivery";
import { cn, formatInr } from "@/lib/utils";
import { FINISH_KINDS, SELLER_TABLE_HEAD, SELLERS_CHECKED, sellerFaqs, sellerPlaceLabel, sellerRows, sellersCheckedLabel } from "@/lib/sellers-compared";
import { GUIDES_PATH } from "@/lib/guides";

export const dynamic = "force-dynamic";

const YOURS_META: Metadata = {
  title: "3D Printed vs Hand-Painted Miniatures",
  description:
    "3D printed, hand-painted or marketplace miniature from a photo? How they compare on likeness, colour, durability, price and delivery time in India.",
  alternates: { canonical: "/3d-miniature-comparison" },
};

/**
 * The comparison shoppers assemble themselves from five tabs (and that AI
 * answers currently stitch together from competitors). Every claim about our
 * own process is a confirmed fact; claims about other options are general and
 * hedged. Named sellers appear only in "Sellers in India compared" (owner, 7 Dec
 * 2026: OK to name them factually): each cell is what that seller's own site
 * stated on the checked date (lib/sellers-compared.ts), nothing negative.
 */
export async function generateMetadata(): Promise<Metadata> {
  return isSparky() ? sparkyGuideMetadata("/3d-miniature-comparison") : withShareCard(YOURS_META, "/3d-miniature-comparison");
}

export default async function Comparison() {
  if (isSparky()) return <SparkyBuyingGuide />;
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const from = figurineFrom(products);
  const brand = settings.brandName;
  const window = arrivalWindow(settings);
  // "Sellers in India compared": our row from the live catalog and settings, the others as checked on their own sites.
  const solo = products.find((p) => p.id === "solo-figurine");
  const soloSize = solo?.sizes.find((z) => z.priceInr === from)?.label.replace(/^[^·]*·\s*/, "") ?? null;
  const sellerFacts = { brand, city: settings.city || "Bengaluru", from, fromSize: soloSize, window };
  const sellers = sellerRows(sellerFacts);
  const printedLead = window
    ? `${window.minDays}–${window.maxDays} days in total, often sooner (exact dates shown on each product page).`
    : "See each product page for the current arrival dates.";

  // Market facts checked 2 Dec 2026 on sellers' own sites, IndiaMART and Amazon.in (owner: "do 1"):
  // everything3dindia.com, 3dminiaturestudio.in, statuemini3d.com, 3dselfiy.com, pixacrafts.com,
  // indiamart.com/ikix-my3dprints, mycutemini.com, wol3d.com, amazon.in "custom 3d miniature from photo".
  // Details: docs/ai-context/reports/Competitor profiles 2026-12-02.md. Re-check before changing a number.
  const rows: { label: string; printed: string; painted: string; marketplace: string; flat: string }[] = [
    {
      label: "Made from your photo?",
      printed: "Yes: designed from your photo, with a free preview you approve before printing.",
      painted: "Usually yes, sculpted by hand from your photo.",
      marketplace: "Many Amazon listings now say they're made from your photo; most are small, about 13 cm (5 in).",
      flat: "Yes, but it stays a flat drawing or print.",
    },
    {
      label: "How the colour is applied",
      printed: "The colour is in the PLA+ filament itself, so it's washable and won't peel off like hand painting can.",
      painted: "Paint on the surface; it can wear or scuff over time.",
      marketplace: "Varies by listing; look at real customer photos before you order.",
      flat: "Ink on paper or canvas.",
    },
    {
      label: "Do you see it before it's made?",
      printed: "Yes: free AI design preview, change outfits, pose or colours, then approve. Photos of the finished piece before shipping.",
      painted: "Usually a 3D preview, but often only after you pay.",
      marketplace: "Rarely; you usually see a stock photo.",
      flat: "Usually a proof.",
    },
    {
      label: "Typical lead time",
      printed: printedLead,
      painted: "About 2–3 weeks at the studios we checked; 3–6 weeks if fully handmade.",
      marketplace: "Fast for stock items; custom ones vary.",
      flat: "Fast.",
    },
    {
      label: "Typical price (single figure, India)",
      printed: from ? `from ${formatInr(from)} at ${brand}, delivery and name base included.` : "See the price guide.",
      painted: "Painted resin from about ₹3,500 (20 cm / 8 in); fully handmade from about ₹8,500.",
      marketplace: "About ₹700–₹3,000 on Amazon.in, mostly about 13 cm (5 in).",
      flat: "Roughly ₹300–₹1,000 (checked October 2026).",
    },
    {
      label: "Best for",
      printed: "Buyers who want to approve the likeness first, want solid colours that can be washed, and need a firm delivery date.",
      painted: "Collectors who want hand-painted shading and can wait.",
      marketplace: "A quick, cheap novelty when likeness doesn't matter.",
      flat: "A card-style gift or a wall frame.",
    },
  ];

  // Owner (2 Dec 2026): multi-colour PLA+ only, no resin ever. Honest trade-offs so buyers comparing makers get straight answers.
  const materialRows: { aspect: string; pla: string; resin: string }[] = [
    {
      aspect: "How the colour gets on",
      pla: "Coloured PLA+ filament goes straight into the print. There's no paint on top, so nothing can peel.",
      resin: "Printed in plain resin, then painted by hand on the outside.",
    },
    {
      aspect: "Surface up close",
      pla: "Fine horizontal FDM layer lines up close; smooth solid colour from arm's length.",
      resin: "Smoother surface and finer detail at very small sizes, plus painted shading.",
    },
    {
      aspect: "Preview before paying?",
      pla: `At ${brand}, yes. You see a free AI design preview before you pay anything, and photos of the finished print before it ships.`,
      resin: "Most painted resin studios we checked share a 3D preview only after payment.",
    },
    {
      aspect: "Delivery time",
      pla: printedLead,
      resin: "About 2–3 weeks at the Indian studios we checked (2 December 2026).",
    },
    {
      aspect: "When it's the better pick",
      pla: "When you want to approve the likeness before paying, bright solid colours that don't peel, and delivery within 7–10 days.",
      resin: "When you specifically want hand-painted facial shading or very fine surface texture and have 2–3 weeks.",
    },
  ];

  const checklist = [
    "Preview before paying: ask whether you see and approve the design before paying, or only after checkout.",
    "Exact height in cm and inches: compare prices at the same size (13 cm ≈ 5.1 in, 15 cm ≈ 5.9 in, 18 cm ≈ 7.1 in, 20 cm ≈ 8 in).",
    "What is included: check whether the display base, design changes and delivery across India are in the price or added at checkout.",
    "Real finished photos: look for photos of printed pieces, not only digital 3D renders.",
    "Real business details: a named studio, city, responsive WhatsApp number and a published refund policy.",
  ];

  const faqs = [
    {
      question: "Is PLA+ or resin better for a custom 3D miniature?",
      answer: `They suit different buyers. Hand-painted resin gives a smoother surface and painted shading, though the studios we checked take about 2–3 weeks and often show the design only after you pay. ${brand} prints only in multi-colour PLA+ filament, with no resin and no paint. The colour is inside the material, so it's washable and won't peel. You see a free preview before paying, and it arrives ${window ? `in ${window.minDays}–${window.maxDays} days` : "free across India"}.`,
    },
    {
      question: "Is a 3D printed miniature better than a hand-painted one?",
      answer: "They're different. Painted studios often give you a bigger figure for the money (about 20 cm / 8 in from ₹3,500), but the paint sits on the surface, delivery takes about 2–3 weeks, and most show you the design only after you pay. With a multi-colour 3D printed miniature the colour is in the filament, it's ready in days, and you approve a free preview before paying. If you want to see the likeness before you pay, printed is the safer choice.",
    },
    {
      question: "Why are marketplace 3D miniatures so cheap?",
      answer: "Most are small, about 13 cm (5 in), and cost about ₹700–₹3,000 on Amazon.in. Before ordering, check whether you approve a design before it's made, the exact size, and reviews with real customer photos. A miniature designed from your photo includes design work, a preview and your approval, which is what you're paying for.",
    },
    {
      question: "Half-body or full-body: which shows the face better?",
      answer: `${brand} figures are full-body. At the same overall height, a bust puts more of the height into the face, so if facial detail matters most to you, choose a larger size (Large or XL) where the face is bigger, and send a sharp, front-facing photo.`,
    },
    {
      question: "Will the print look exactly like the preview?",
      answer: "The preview is a concept of your figurine. When we prepare it for 3D printing, very fine details and busy patterns are simplified and poses can be adjusted slightly for stability; we keep the likeness and the overall feel as close as possible, and you get photos of the finished piece before it ships.",
    },
    {
      question: "How do I know a seller is genuine?",
      answer: "Look for a price that includes delivery, a preview you approve before printing, photos of finished pieces from real customers, a named business with an address and a WhatsApp number that answers, and reviews on Google as well as on the seller's own site.",
    },
  ];

  faqs.push(...sellerFaqs(sellerFacts));

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "3D miniature comparison", path: "/3d-miniature-comparison" },
    ]),
    faqLd(faqs),
    guidePageLd({ name: "3D printed vs hand-painted vs marketplace miniatures, compared", description: fitDescription(YOURS_META.description!), path: "/3d-miniature-comparison", products, about: ["solo-figurine", "couple-figurine"], dateModified: pageUpdatedAt("/3d-miniature-comparison") }),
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
            <span className="text-gold-light">3D miniature comparison</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">3D printed vs hand-painted vs marketplace miniatures, compared</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80">
            A 3D miniature from a photo can mean four different things in India. This page lays them side by side on likeness, colour, durability, lead time and price, so you can pick the right one, even if it isn&apos;t ours.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> See your free preview <ArrowRight />
            </Link>
            <Link href="/3d-miniature-price-in-india" className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
              Prices in India
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-12 px-4 pt-12 sm:px-6">
        <ShortAnswer answer={comparisonAnswer({ brand, city: settings.city || "Bengaluru", products, window: arrivalWindow(settings) })} />
        <section>
          <h2 className="text-2xl font-semibold">Side by side</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            The {brand} column describes exactly how we work. The other columns describe each option in general, not any particular seller. Prices and times were checked on 2 December 2026 on sellers&apos; own sites, IndiaMART and Amazon.in (smallest listed size); they change, so always check what is included.
          </p>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[760px] text-left text-sm" data-testid="comparison-table">
              <thead className="bg-muted text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3"></th>
                  <th className="px-4 py-3 text-foreground">Multi-colour 3D printed ({brand})</th>
                  <th className="px-4 py-3">Hand-sculpted / hand-painted</th>
                  <th className="px-4 py-3">Marketplace prints</th>
                  <th className="px-4 py-3">2D caricature / photo gift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface align-top">
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" className="px-4 py-3 font-semibold whitespace-nowrap">{r.label}</th>
                    <td className="px-4 py-3 bg-accent-soft/40">{r.printed}</td>
                    <td className="px-4 py-3 text-muted-foreground">{r.painted}</td>
                    <td className="px-4 py-3 text-muted-foreground">{r.marketplace}</td>
                    <td className="px-4 py-3 text-muted-foreground">{r.flat}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="sellers" className="scroll-mt-20" data-testid="sellers-compared">
          <h2 className="text-2xl font-semibold">Sellers in India compared</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Sellers that make a custom miniature from your photo and show a price on their own website. Each row is what that seller&apos;s own site stated when we
            checked on <time dateTime={SELLERS_CHECKED}>{sellersCheckedLabel()}</time>, in A to Z order after ours. Prices and times change, so check the
            seller&apos;s site before you order. The {brand} row comes from our live catalog.
          </p>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[860px] text-left text-sm" data-testid="sellers-table">
              <caption className="sr-only">Custom 3D miniature sellers in India: finish, starting price, preview and delivery</caption>
              <thead className="bg-muted text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  {SELLER_TABLE_HEAD.map((h) => (
                    <th key={h} scope="col" className="px-4 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface align-top">
                {sellers.map((s) => (
                  <tr key={s.name} className={s.ours ? "bg-accent-soft/40" : undefined}>
                    <th scope="row" className="px-4 py-3 font-semibold">
                      {s.name}
                      <span className="block text-xs font-normal text-muted-foreground">{sellerPlaceLabel(s)}</span>
                    </th>
                    <td className="px-4 py-3">{s.finish}</td>
                    <td className="px-4 py-3">{s.startingPrice}</td>
                    <td className="px-4 py-3">{s.preview}</td>
                    <td className="px-4 py-3">
                      {s.delivery}
                      {!s.ours && <span className="mt-1 block text-xs text-muted-foreground">Source: {s.source}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="mt-6 text-lg font-semibold">The four finishes in the table</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {FINISH_KINDS.map((k) => (
              <div key={k.title} className="rounded-2xl border border-border bg-surface p-4">
                <dt className="font-semibold">{k.title}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{k.text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm">
            <Link href={`${GUIDES_PATH}/3d-printed-vs-hand-painted-vs-resin`} className="font-semibold text-accent underline underline-offset-4">
              Printed vs hand-painted vs resin: pros and cons of each
            </Link>
          </p>
        </section>

        <section data-testid="pla-vs-resin">
          <h2 className="text-2xl font-semibold">Multi-colour PLA+ filament vs hand-painted resin</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {brand} prints only in multi-colour PLA+ filament (no resin, no paint). Below is how PLA+ compares with the hand-painted resin studios we checked in India, including where resin does better.
          </p>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-muted text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3"></th>
                  <th className="px-4 py-3 text-foreground">Multi-colour PLA+ ({brand})</th>
                  <th className="px-4 py-3">Hand-painted resin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface align-top">
                {materialRows.map((m) => (
                  <tr key={m.aspect}>
                    <th scope="row" className="px-4 py-3 font-semibold whitespace-nowrap">{m.aspect}</th>
                    <td className="px-4 py-3 bg-accent-soft/40">{m.pla}</td>
                    <td className="px-4 py-3 text-muted-foreground">{m.resin}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">What a 3D printed miniature looks like up close</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Fine horizontal layer lines are part of FDM 3D printing and visible when you look closely; from arm&apos;s length the figure reads as smooth, solid colour. Very thin details (chains, straps, wisps of hair) are made thicker or left out so nothing snaps, and patterned fabric becomes solid colour.
            </p>
          </div>
          <div className="rounded-3xl border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">Half-body or full-body?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {brand} figures are full-body on a free name base, which shows the outfit, pose and props. If the face is what matters most, choose a larger size so the face itself is bigger, and send a sharp, front-facing photo in good light.
            </p>
          </div>
          <div className="rounded-3xl border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">Realistic or big-head style?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              The design studio shows you two styles from the same photo, or you can ask for a{" "}
              <Link href="/custom-bobblehead" className="font-semibold text-accent underline">bobblehead (big head that bobbles)</Link>{" "}
              or an{" "}
              <Link href="/custom-anime-figurine" className="font-semibold text-accent underline">anime look</Link>.
            </p>
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6" data-testid="buyer-checklist">
          <h2 className="text-xl font-semibold">5 things to check before ordering a 3D miniature in India</h2>
          <ul className="mt-4 space-y-2.5">
            {checklist.map((c) => (
              <li key={c} className="flex items-start gap-2.5 text-[15px] text-muted-foreground">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {c}
              </li>
            ))}
          </ul>
        </section>

        <Showcase sets={fullShowcaseSets()} heading="Real PLA+ prints from our studio: photo, preview and finished piece" />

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
          <h2 className="text-lg font-semibold">Next</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/3d-miniature-price-in-india" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Prices in India</Link></li>
            <li><Link href="/3d-miniature-from-photo" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">How a 3D miniature is made</Link></li>
            <li><Link href="/products" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Shop the catalog</Link></li>
            <li><Link href={GUIDES_PATH} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">All guides</Link></li>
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
