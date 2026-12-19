import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { isSparky } from "@/lib/theme";
import { localCity } from "@/lib/city";
import { SparkyPrinting } from "@/components/site/sparky-pages";
import { localize, localizeMetadata } from "@/lib/localize";
import Link from "next/link";
import { ArrowRight, Boxes, ChevronRight, FileUp, Lightbulb, MessageCircle, Package, Printer, Truck } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { getSettings } from "@/lib/data/site";
import { breadcrumbLd, faqLd, jsonLd, siteBase } from "@/lib/structured-data";
import { cn, waLink } from "@/lib/utils";
import { listProducts } from "@/lib/data/site";
import { PRINTING_H1, PRINTING_TITLE, printGroups } from "@/lib/print-catalog";

export const dynamic = "force-dynamic";

const META: Metadata = {
  // "3d printing service online" and "3d printing online india" are what people type (keyword research, 7 Dec 2026).
  title: PRINTING_TITLE,
  description:
    "3D printing service for all of India: send a photo, sketch, idea or 3D file and get a free quote on WhatsApp. Multi-colour PLA+, made in Bengaluru. Name plates, lamps and lamp shades, replacement parts, toys and figurines, trophies, prototypes, props and mascots. STL/3MF/OBJ files accepted, PLA/PLA+ and PETG, parts up to about 25 cm, dispatched in 5–7 days.",
  alternates: { canonical: "/3d-printing-service" },
};

const STEPS = [
  { icon: FileUp, title: "Send your file or idea", text: "Share an STL, 3MF or OBJ file on WhatsApp. No 3D model yet? A sketch, photo or description works too." },
  { icon: MessageCircle, title: "Get a free quote", text: "We check the model, suggest the right material and size, and send a quote. Nothing is charged for quoting." },
  { icon: Printer, title: "We print it", text: "Once you confirm and pay, your part goes on our Bambu Lab A1 or Snapmaker U1 FDM printers." },
  { icon: Truck, title: "Dispatched in 5–7 days", text: "Your print is dispatched in about 5–7 days and shipped to any address in India." },
];

const MATERIALS = [
  {
    name: "PLA / PLA+",
    text: "Sharp detail and a clean finish. Good for display models, prototypes, décor, figurines, cosplay pieces and gifts. Available in multiple colours, including multi-colour prints.",
  },
  {
    name: "PETG",
    text: "Tougher and more heat- and moisture-resistant than PLA+. A good choice for functional parts, brackets, enclosures and things used outdoors or in a warm room.",
  },
];

/**
 * Service page for "3D printing service in India" searches (people and AI
 * assistants). Every fact here was confirmed by the owner on 2026-10-17:
 * PLA/PLA+ and PETG, Bambu Lab A1 + Snapmaker U1, STL/3MF/OBJ or an idea to
 * model, free quote per job, dispatch in 5–7 days, shipping across India.
 * 7 Dec 2026 (keyword plan): this page is the A to Z of what we print, in seven
 * groups (lib/print-catalog.ts), instead of a page for every object. The owner
 * confirmed the LED light for lamps and name plates for home and desk.
 */

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  if (isSparky())
    return {
      title: `3D Printing Service in ${localCity(s.city).name} — Parts, Prototypes, Props & Gifts`,
      description: `Custom 3D printing by ${s.brandName} in ${localCity(s.city).name}: send an STL/3MF/OBJ file or an idea on WhatsApp, get a free quote, and we print and ship it across India.`,
      alternates: { canonical: "/3d-printing-service" },
    };
  return withShareCard(localizeMetadata(META, s.city), "/3d-printing-service");
}

export default async function PrintingService() {
  const settings = await getSettings();
  if (isSparky()) return <SparkyPrinting s={settings} />;
  const groups = printGroups((await listProducts().catch(() => [])).map((p) => p.id));
  const L = (t: string) => localize(t, settings.city);
  const quoteLink = settings.whatsapp ? waLink(settings.whatsapp, "Hi! I'd like a quote for a 3D print. Here's my file / idea:") : null;

  const faqs = [
    {
      question: "How much does 3D printing cost?",
      answer:
        "Every job is quoted for free. The price depends on the size of the part, the material, how long it takes to print and how many copies you need, plus 3D modelling time if you send an idea instead of a file. Send your file or idea on WhatsApp and we'll reply with a quote.",
    },
    {
      question: "Can you 3D print lamps, toys, spare parts or trophies?",
      answer:
        "Yes. We print custom lamps and lamp shades, toys and figurines, replacement parts for appliances and furniture, trophies and name plates, prototypes, props and mascots, in PLA/PLA+ or PETG. One piece can be up to about 25 cm. Lamps and lithophane photo lamps come with the LED light. Send a file or a photo of what you need and we'll quote it.",
    },
    {
      question: L("Where do you 3D print, and do you deliver all over India?"),
      answer: L("We print in our Bengaluru studio and ship to any address in India, every city and town. Bengaluru orders usually arrive a little sooner."),
    },
    {
      question: "Which file formats do you accept?",
      answer: "STL, 3MF and OBJ. If you don't have a 3D file, send a sketch, a photo or a description and we can model it for you (modelling is included in the quote).",
    },
    {
      question: "What's the biggest part you can print?",
      answer: L("Up to about 25 cm in one piece (our Bambu Lab A1 has a 256 × 256 × 256 mm build area). If your part is bigger, send it anyway and we'll tell you what's possible."),
    },
    {
      question: "Which material should I choose?",
      answer: "PLA/PLA+ for display models, prototypes, décor and anything that needs fine detail or several colours. PETG for functional parts that need to be tougher or handle more heat and moisture. We'll recommend one when we quote.",
    },
    {
      question: "How long does it take, and do you ship anywhere in India?",
      answer: "Prints are dispatched in about 5–7 days after you confirm and pay, and we ship to any address in India.",
    },
    {
      question: "Can you print in more than one colour?",
      answer: "Yes, we print multi-colour parts in PLA+. Tell us the colours you need when you send your file.",
    },
  ];

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "3D printing service", path: "/3d-printing-service" },
    ]),
    faqLd(faqs),
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: "Custom 3D printing service",
      serviceType: "3D printing service",
      description: L(String(META.description)),
      url: `${siteBase()}/3d-printing-service`,
      provider: { "@id": `${siteBase()}/#organization` },
      areaServed: { "@type": "Country", name: "India" },
    },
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
            <span className="text-gold-light">3D printing service</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">{PRINTING_H1}</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80">
            Send us a 3D file, or just an idea, sketch or photo, and {settings.brandName} will print it in PLA/PLA+ or PETG, in one colour or several.
            Free quote on WhatsApp, dispatched in about 5–7 days, shipped across India from {settings.city || "Bengaluru"}.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            {quoteLink ? (
              <a href={quoteLink} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
                <MessageCircle /> Get a free quote on WhatsApp <ArrowRight />
              </a>
            ) : (
              <Link href="/contact" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
                Get a free quote <ArrowRight />
              </Link>
            )}
            <Link href="/3d-miniature-from-photo" className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
              Figurine from a photo instead?
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <section>
          <h2 className="text-2xl font-semibold">How it works</h2>
          <ol className="mt-5 grid gap-3 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 rounded-3xl border border-border bg-surface p-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-gold">
                  <s.icon className="size-5" />
                </span>
                <div>
                  <h3 className="font-bold">
                    {i + 1}. {s.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">{L(s.text)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Materials</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {MATERIALS.map((m) => (
              <div key={m.name} className="rounded-3xl border border-border bg-surface p-5">
                <h3 className="font-bold">{m.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{m.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="what-we-print" className="scroll-mt-20" data-testid="print-groups">
          <h2 className="flex items-center gap-2 text-2xl font-semibold"><Boxes className="size-6 text-gold" /> What we 3D print</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
            Everything below is printed in multi-colour PLA+ or PETG from your photo, sketch, idea or 3D file.
            Tell us what you need on WhatsApp for a free quote; it is made in {settings.city || "Bengaluru"} and delivered all over India.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {groups.map((g) => (
              <div key={g.id} id={g.id} className="scroll-mt-20 rounded-3xl border border-border bg-surface p-5">
                <h3 className="font-bold">{g.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{g.intro}</p>
                <ul className="mt-3 space-y-1.5 text-[15px] text-muted-foreground">
                  {g.items.map((i) => (
                    <li key={i.label}>
                      •{" "}
                      {i.href ? (
                        <Link href={i.href} className="font-semibold text-foreground underline underline-offset-4">{i.label}</Link>
                      ) : (
                        i.label
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Don&apos;t see your item? Send a photo or a sketch anyway and we&apos;ll tell you if it can be printed.
          </p>
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Printer className="size-5 text-gold" /> Our setup</h2>
          <ul className="mt-3 space-y-1.5 text-[15px] text-muted-foreground">
            <li>• {L("FDM printing on Bambu Lab A1 and Snapmaker U1")}</li>
            <li>• Parts up to about 25 cm in one piece</li>
            <li>• Multi-colour printing in PLA+</li>
            <li>• Files: STL, 3MF or OBJ, or we model it from your idea</li>
          </ul>
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2 text-xl font-semibold"><Lightbulb className="size-5 text-gold" /> If you don&apos;t have a 3D file</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Send a sketch, a photo of the object, or a description with rough measurements. We&apos;ll design the 3D model for you, show it to you before printing,
            and include the modelling in your quote.
          </p>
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

        <section className="rounded-3xl bg-primary p-6 text-primary-foreground sm:p-8">
          <h2 className="flex items-center gap-2 text-2xl font-semibold"><Package className="size-6 text-gold" /> Ready to print?</h2>
          <p className="mt-2 text-primary-foreground/80">Send your file or idea. The quote is free, and you don&apos;t have to go ahead with it.</p>
          <div className="mt-5">
            {quoteLink ? (
              <a href={quoteLink} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
                <MessageCircle /> WhatsApp us for a quote
              </a>
            ) : (
              <Link href="/contact" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
                Contact us for a quote
              </Link>
            )}
          </div>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I have a 3D printing request."
      />
    </article>
  );
}
