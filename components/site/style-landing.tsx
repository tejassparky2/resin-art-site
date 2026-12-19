import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronRight, Sparkles } from "lucide-react";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { UploadToStudio } from "@/components/site/upload-to-studio";
import { buttonClass } from "@/components/ui/button";
import { breadcrumbLd, faqLd, jsonLd } from "@/lib/structured-data";
import { cn } from "@/lib/utils";

/**
 * Shared layout for "style" landing pages (anime figurine, cake topper,
 * bobblehead…): hero with the facts first, how it works, ideas, what you
 * get, FAQ with FAQPage markup, related links. Content comes from each page.
 */
export type StyleLandingProps = {
  slug: string;
  crumb: string;
  h1: string;
  summary: string;
  summaryTestId?: string;
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
  /** Hero buttons of its own (bulk pages: "Add 10 to cart", WhatsApp, the form), in place of primary/secondary. */
  actions?: React.ReactNode;
  steps: { title: string; text: string }[];
  ideas: { title: string; text: string }[];
  /** Heading of the ideas grid (default "Ideas"). */
  ideasTitle?: string;
  note?: { title: string; text: string };
  /** Show the note first, right under the hero (cake topper: "is it safe on the cake?"). */
  noteFirst?: boolean;
  /** Page-specific sections (answer paragraphs, tables, date block) shown before "How it works". */
  children?: React.ReactNode;
  includes: string[];
  productLinks: { href: string; label: string }[];
  faqs: { question: string; answer: string }[];
  related: { href: string; label: string }[];
  /** Yours3D: the page's WebPage markup (guidePageLd), added to the breadcrumbs and FAQ. */
  pageLd?: object | null;
  /** Yours3D: mobile sticky bar (Free preview + WhatsApp) at bottom of screen. */
  stickyBar?: { previewHref?: string; previewLabel?: string; whatsapp?: string | null; waText?: string };
  /** Yours3D: optional inline photo upload box near the top of high-traffic landing pages. */
  upload?: { productId: string; style?: string };
};

/** An H2 with a short answer paragraph under it, and an optional link. */
export function AnswerSection({ id, title, children, link }: { id?: string; title: string; children: React.ReactNode; link?: { href: string; label: string } }) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{children}</p>
      {link && (
        <p className="mt-3 text-sm">
          <Link href={link.href} className="font-semibold text-accent underline underline-offset-4">
            {link.label}
          </Link>
        </p>
      )}
    </section>
  );
}

/** A small facts table (prices, sizes). Scrolls sideways on narrow phones instead of squeezing. */
export function FactsTable({ caption, head, rows, testId }: { caption: string; head: string[]; rows: string[][]; testId?: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border" data-testid={testId}>
      <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-border">
              {r.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="px-4 py-3 font-semibold">
                    {cell}
                  </th>
                ) : (
                  <td key={i} className="px-4 py-3 text-muted-foreground">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StyleLanding(p: StyleLandingProps) {
  const note = p.note && (
    <section className="rounded-3xl border border-sun/60 bg-sun-soft p-5">
      <h2 className="font-semibold">{p.note.title}</h2>
      <p className="mt-1 text-sm">{p.note.text}</p>
    </section>
  );
  const ld = [breadcrumbLd([{ name: "Home", path: "/" }, { name: p.crumb, path: `/${p.slug}` }]), faqLd(p.faqs), ...(p.pageLd ? [p.pageLd] : [])];
  return (
    <article className={p.stickyBar ? "pb-24 sm:pb-16" : "pb-16"}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">{p.crumb}</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">{p.h1}</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid={p.summaryTestId}>
            {p.summary}
          </p>
          {p.actions ? (
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{p.actions}</div>
          ) : (
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href={p.primary.href} className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> {p.primary.label} <ArrowRight />
            </Link>
            {p.secondary && (
              <Link href={p.secondary.href} className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
                {p.secondary.label}
              </Link>
            )}
          </div>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        {p.upload && <UploadToStudio productId={p.upload.productId} style={p.upload.style} />}
        {p.noteFirst && note}
        {p.children}
        <section>
          <h2 className="text-2xl font-semibold">How it works</h2>
          <ol className="mt-4 space-y-3">
            {p.steps.map((s, i) => (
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
          <h2 className="text-2xl font-semibold">{p.ideasTitle ?? "Ideas"}</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {p.ideas.map((idea) => (
              <div key={idea.title} className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
                <h3 className="font-bold">{idea.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{idea.text}</p>
              </div>
            ))}
          </div>
        </section>

        {!p.noteFirst && note}

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="text-xl font-semibold">What you get</h2>
          <ul className="mt-3 space-y-2">
            {p.includes.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {t}
              </li>
            ))}
          </ul>
          {p.productLinks.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-3 text-sm">
              {p.productLinks.map((l) => (
                <Link key={l.href} href={l.href} className="font-semibold text-accent underline">
                  {l.label}
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Questions</h2>
          <div className="mt-4 space-y-3">
            {p.faqs.map((f) => (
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
            {p.related.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {p.stickyBar && <LandingStickyBar {...p.stickyBar} />}
    </article>
  );
}

/** "Delivered within 7–10 days …" from the live settings window. */
export function deliveryLine(window: { minDays: number; maxDays: number } | null): string {
  return window ? `Delivered within ${window.minDays}–${window.maxDays} days of your order, often sooner.` : "Made to order and delivered across India.";
}
