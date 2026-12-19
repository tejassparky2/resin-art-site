import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronRight, MessageCircle, Sparkles } from "lucide-react";
import { ProductCard } from "@/components/site/product-card";
import { buttonClass } from "@/components/ui/button";
import type { RatingSummary } from "@/lib/data/reviews";
import type { Product } from "@/lib/site-types";
import { breadcrumbLd, faqLd, jsonLd } from "@/lib/structured-data";
import { cn, waLink } from "@/lib/utils";

/*
 * Sparky3D Craft Co's guide and idea pages (gift guides, price guide, how
 * it's made, buying guide, style pages). One street-pop layout; every page
 * passes in its own Sparky text, so nothing here repeats yours3dindia.com.
 */

export type SparkyBlock =
  | { kind: "checks"; title: string; items: string[]; id?: string }
  | { kind: "cards"; title: string; items: { title: string; text: string }[]; id?: string }
  | { kind: "steps"; title: string; items: { title: string; text: string }[]; id?: string }
  | { kind: "text"; title: string; paras: string[]; id?: string }
  | { kind: "table"; title: string; head: string[]; rows: string[][]; note?: string; id?: string }
  | { kind: "chips"; title: string; items: string[]; note?: string; id?: string }
  | { kind: "products"; title: string; products: Product[]; id?: string };

export type SparkyArticleProps = {
  crumbs: { name: string; path: string }[];
  eyebrow: string;
  h1: string;
  summary: string;
  summaryTestId?: string;
  primary: { href: string; label: string; testId?: string };
  secondary?: { href: string; label: string };
  whatsapp?: { number: string; text: string };
  blocks: SparkyBlock[];
  faqs: { question: string; answer: string }[];
  related: { href: string; label: string }[];
  ratings?: Map<string, RatingSummary>;
};


function Faqs({ faqs }: { faqs: { question: string; answer: string }[] }) {
  return (
    <div className="mt-4 space-y-3">
      {faqs.map((f) => (
        <details key={f.question} className="group border-2 border-[#0a0a0a] bg-white px-5 open:shadow-[4px_4px_0_#0a0a0a]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-bold [&::-webkit-details-marker]:hidden">
            {f.question}
            <ChevronDown className="size-5 shrink-0 transition group-open:rotate-180" />
          </summary>
          <p className="pb-5 text-sm leading-relaxed text-[#2a2a2a]">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}

function Block({ b, ratings }: { b: SparkyBlock; ratings?: Map<string, RatingSummary> }) {
  const h2 = <h2 className="text-2xl text-balance sm:text-3xl">{b.title}</h2>;
  switch (b.kind) {
    case "checks":
      return (
        <section id={b.id}>
          {h2}
          <ul className="mt-4 space-y-2.5 text-[15px]">
            {b.items.map((t) => (
              <li key={t} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {t}
              </li>
            ))}
          </ul>
        </section>
      );
    case "cards":
      return (
        <section id={b.id}>
          {h2}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {b.items.map((c) => (
              <div key={c.title} className="border-[3px] border-[#0a0a0a] bg-white p-5 shadow-[5px_5px_0_#0a0a0a]">
                <h3 className="text-lg">{c.title}</h3>
                <p className="mt-1.5 text-sm text-[#2a2a2a]">{c.text}</p>
              </div>
            ))}
          </div>
        </section>
      );
    case "steps":
      return (
        <section id={b.id}>
          {h2}
          <ol className="mt-5 space-y-3">
            {b.items.map((s, i) => (
              <li key={s.title} className="flex gap-4 border-2 border-[#0a0a0a] bg-white p-4">
                <span className="flex size-9 shrink-0 items-center justify-center bg-[#0a0a0a] font-black text-[var(--orange)]">{i + 1}</span>
                <div>
                  <h3 className="text-base">{s.title}</h3>
                  <p className="mt-1 text-sm text-[#2a2a2a]">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      );
    case "text":
      return (
        <section id={b.id}>
          {h2}
          {b.paras.map((p) => (
            <p key={p} className="mt-3 text-[15px] leading-relaxed text-[#2a2a2a]">{p}</p>
          ))}
        </section>
      );
    case "table":
      return (
        <section id={b.id}>
          {h2}
          <div className="mt-5 overflow-x-auto border-[3px] border-[#0a0a0a]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0a0a0a] text-white">
                <tr>{b.head.map((h) => <th key={h} className="px-3 py-3 font-bold sm:px-4">{h}</th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((r, i) => (
                  <tr key={r.join("|")} className={i % 2 ? "bg-[var(--sun)]/30" : "bg-white"}>
                    {r.map((c, j) => <td key={j} className={cn("px-3 py-3 sm:px-4", j === 0 && "font-bold", /^[+ ]*₹/.test(c) && "whitespace-nowrap")}>{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.note && <p className="mt-2 text-xs text-muted-foreground">{b.note}</p>}
        </section>
      );
    case "chips":
      return (
        <section id={b.id}>
          {h2}
          <ul className="mt-4 flex flex-wrap gap-2">
            {b.items.map((t) => (
              <li key={t} className="border-2 border-[#0a0a0a] bg-[var(--sun)] px-3 py-1.5 text-sm font-bold">{t}</li>
            ))}
          </ul>
          {b.note && <p className="mt-2 text-xs text-muted-foreground">{b.note}</p>}
        </section>
      );
    case "products":
      return b.products.length ? (
        <section id={b.id}>
          {h2}
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {b.products.map((p, i) => <ProductCard key={p.id} product={p} index={i} rating={ratings?.get(p.id)} />)}
          </div>
        </section>
      ) : null;
  }
}

/** A Sparky guide page: poster header, content blocks, FAQ (with FAQPage markup), links. */
export function SparkyArticle(p: SparkyArticleProps) {
  const ld = [breadcrumbLd(p.crumbs), ...(p.faqs.length ? [faqLd(p.faqs)] : [])];
  const trail = p.crumbs.slice(0, -1);
  return (
    <article className="pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="border-b-[3px] border-[#0a0a0a] bg-[var(--orange)]">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs font-bold">
            {trail.map((c) => (
              <span key={c.path} className="inline-flex items-center gap-1">
                <Link href={c.path} className="underline-offset-2 hover:underline">{c.name}</Link>
                <ChevronRight className="size-3" />
              </span>
            ))}
            <span className="bg-[#0a0a0a] px-2 py-0.5 tracking-[0.1em] text-[var(--orange)] uppercase">{p.eyebrow}</span>
          </nav>
          <h1 className="mt-4 text-4xl text-balance sm:text-6xl">{p.h1}</h1>
          <p className="mt-5 max-w-2xl text-lg text-[#1a1a1a]" data-testid={p.summaryTestId}>{p.summary}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link href={p.primary.href} className={buttonClass("primary", "lg")} data-testid={p.primary.testId}>
              <Sparkles /> {p.primary.label} <ArrowRight />
            </Link>
            {p.secondary && (
              <Link href={p.secondary.href} className={cn(buttonClass("outline", "lg"), "bg-white")}>
                {p.secondary.label}
              </Link>
            )}
            {p.whatsapp && (
              <a href={waLink(p.whatsapp.number, p.whatsapp.text)} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("whatsapp", "lg"), "border-2 border-[#0a0a0a]")}>
                <MessageCircle /> WhatsApp us
              </a>
            )}
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        {p.blocks.map((b) => <Block key={b.title} b={b} ratings={p.ratings} />)}
        {p.faqs.length > 0 && (
          <section>
            <h2 className="text-2xl sm:text-3xl">Straight answers</h2>
            <Faqs faqs={p.faqs} />
          </section>
        )}
        {p.related.length > 0 && (
          <section>
            <h2 className="text-lg">Keep exploring</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {p.related.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="inline-flex border-2 border-[#0a0a0a] bg-white px-4 py-2 text-sm font-bold hover:bg-[var(--sun)]">
                    {r.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
