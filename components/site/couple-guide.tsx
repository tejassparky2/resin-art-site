import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { CoupleSizeRow } from "@/lib/couple-page";
import { formatInr } from "@/lib/utils";

/**
 * Yours3D couple product page (round 2, 7 Dec 2026): the sizes-and-prices table.
 * Every figure comes from the live catalog (lib/couple-page.ts).
 */
export function CoupleSizesBlock({ rows }: { rows: CoupleSizeRow[] }) {
  return (
    <section aria-labelledby="couple-sizes-h" className="max-w-2xl rounded-3xl border border-border bg-surface p-6" data-testid="couple-sizes-block">
      <h2 id="couple-sizes-h" className="text-xl font-semibold text-balance">Couple 3D miniature sizes and prices</h2>
      <table className="mt-3 w-full text-left text-[15px]" data-testid="couple-sizes">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="pb-1 font-medium">Size (height)</th>
            <th scope="col" className="pb-1 font-medium">Price for the couple</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border/60">
              <td className="py-2 pr-3">{r.label}</td>
              <td className="py-2 font-semibold">{formatInr(r.priceInr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm text-muted-foreground">
        Each price is for both people on one base, with the free name base and free delivery across India.
      </p>
    </section>
  );
}

/** The couple page's own questions and the gift guides that sell this piece. */
export function CoupleFaqBlock({ faqs, links }: { faqs: { question: string; answer: string }[]; links: { href: string; label: string }[] }) {
  return (
    <section className="border-t border-border" data-testid="couple-faqs">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
        <h2 className="text-2xl font-semibold">Couple 3D miniature: your questions</h2>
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
        <h3 className="mt-8 text-lg font-semibold">Couple gift guides</h3>
        <ul className="mt-3 flex flex-wrap gap-2" data-testid="couple-guides">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
