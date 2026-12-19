import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, Sparkles } from "lucide-react";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { ShortAnswer } from "@/components/site/short-answer";
import { Showcase } from "@/components/site/showcase";
import { FactsTable } from "@/components/site/style-landing";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { buildGuide, buildGuides, guidePath, GUIDES_PATH, GUIDES_PUBLISHED, type GuideBlock } from "@/lib/guides";
import { formatUpdated, isoUpdated, pageUpdatedAt } from "@/lib/page-dates";
import { pageShareMeta } from "@/lib/seo";
import { showcaseFor } from "@/lib/showcase";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { articleLd, breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * One Yours3D guide article (compete plan, 7 Dec 2026): a short answer first, then
 * sections with tables, questions with FAQPage markup, Article markup and links
 * to the products. All words and numbers come from lib/guides.ts, which reads
 * prices from the live catalog and price list. Not on the Sparky3D Craft Co site.
 */
async function facts() {
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  return {
    settings,
    products,
    guideFacts: { brand: settings.brandName, city: settings.city || "Bengaluru", products, priceList: settings.priceList, window: arrivalWindow(settings) },
  };
}

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  const { settings, guideFacts } = await facts();
  const guide = buildGuide((await params).slug, guideFacts);
  if (!guide) return { title: "Guide not found", robots: { index: false } };
  const path = guidePath(guide.slug);
  return {
    title: guide.metaTitle,
    description: guide.description,
    alternates: { canonical: path },
    ...pageShareMeta({ title: guide.metaTitle, description: guide.description, url: path, siteName: settings.brandName, type: "article" }),
  };
}

function Block({ block }: { block: GuideBlock }) {
  if (block.kind === "p") return <p className="text-[15px] leading-relaxed text-muted-foreground">{block.text}</p>;
  if (block.kind === "list")
    return (
      <ul className="list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-muted-foreground">
        {block.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  return (
    <div>
      <FactsTable testId="guide-table" caption={block.caption} head={block.head} rows={block.rows} />
      {block.note && <p className="mt-2 text-sm text-muted-foreground">{block.note}</p>}
    </div>
  );
}

export default async function GuidePage({ params }: PageProps<"/guides/[slug]">) {
  if (isSparky()) notFound();
  const { settings, products, guideFacts } = await facts();
  const guide = buildGuide((await params).slug, guideFacts);
  if (!guide) notFound();
  const path = guidePath(guide.slug);
  const updated = pageUpdatedAt(path);
  // Real print photos only (lib/showcase.ts), and only for a product that is in the catalog.
  const showcase = products.some((p) => p.id === guide.showcase) ? showcaseFor(guide.showcase) : [];
  const others = buildGuides(guideFacts).filter((g) => g.slug !== guide.slug);
  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Guides", path: GUIDES_PATH },
      { name: guide.name, path },
    ]),
    faqLd(guide.faqs),
    guidePageLd({ name: guide.h1, description: guide.description, path, products, about: guide.about, dateModified: updated }),
    articleLd({ headline: guide.h1, description: guide.description, path, datePublished: guide.published ?? GUIDES_PUBLISHED, dateModified: updated, image: showcase.map((s) => s.print) }),
  ].filter(Boolean);

  return (
    <article className="pb-24 sm:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <Link href={GUIDES_PATH} className="hover:text-gold-light">Guides</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">{guide.name}</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">{guide.h1}</h1>
          {updated && (
            <p className="mt-4 text-sm text-primary-foreground/70" data-testid="guide-updated">
              By {settings.brandName} · Updated <time dateTime={isoUpdated(updated)}>{formatUpdated(updated)}</time>
            </p>
          )}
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

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <ShortAnswer answer={guide.answer} />

        {guide.sections.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-20" data-testid={`guide-${s.id}`}>
            <h2 className="text-2xl font-semibold">{s.title}</h2>
            <div className="mt-4 space-y-4">
              {s.blocks.map((b, i) => (
                <Block key={i} block={b} />
              ))}
            </div>
            {s.link && (
              <p className="mt-4 text-sm">
                <Link href={s.link.href} className="font-semibold text-accent underline underline-offset-4">
                  {s.link.label}
                </Link>
              </p>
            )}
          </section>
        ))}

        <Showcase sets={showcase} heading="Real prints from our studio" />

        <section>
          <h2 className="text-2xl font-semibold">Questions</h2>
          <div className="mt-4 space-y-3">
            {guide.faqs.map((f) => (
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

        <section data-testid="guide-links">
          <h2 className="text-lg font-semibold">Products and related pages</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {guide.links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section data-testid="guide-more">
          <h2 className="text-lg font-semibold">More guides</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {others.map((g) => (
              <li key={g.slug}>
                <Link href={guidePath(g.slug)} className="font-semibold text-accent underline underline-offset-4">
                  {g.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <LandingStickyBar previewHref="/studio" whatsapp={settings.whatsapp} waText="Hi! I'd like a custom 3D miniature from my photo." />
    </article>
  );
}
