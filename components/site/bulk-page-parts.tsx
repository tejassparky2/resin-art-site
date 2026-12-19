import Link from "next/link";
import { ArrowRight, FileDown, MessageCircle } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { CorporateForm } from "@/components/site/corporate-form";
import { FactsTable } from "@/components/site/style-landing";
import { PRICE_TABLE_HEAD } from "@/lib/bulk-pages";
import { cn, waLink } from "@/lib/utils";

/**
 * Pieces shared by the bulk pages (return gifts, bulk miniatures, award
 * mementos): the live price table, the enquiry form and the hero buttons.
 */

/** Gold hero link (anchor or page). */
export function HeroLink({ href, children, testId }: { href: string; children: React.ReactNode; testId?: string }) {
  return (
    <Link href={href} data-testid={testId} className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
      {children} <ArrowRight />
    </Link>
  );
}

/** Outline hero link on the dark header. */
export function HeroOutlineLink({ href, children, testId }: { href: string; children: React.ReactNode; testId?: string }) {
  return (
    <Link href={href} data-testid={testId} className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
      {children}
    </Link>
  );
}

/**
 * The corporate gifting brochure (owner, 10 Dec 2026): two A4 pages with the
 * solo and couple prices for 10 or more pieces and the sample price. Made from
 * docs/brochures/corporate/index.html; re-render the PDF there when the bulk
 * prices change, because the prices in it are printed, not live.
 */
export const CORPORATE_BROCHURE_PATH = "/brochures/yours3d-corporate-gifting-brochure.pdf";

/** "Price brochure (PDF)" hero link, for the dark header of the corporate and bulk pages. */
export function BrochureLink({ testId }: { testId?: string }) {
  return (
    <a
      href={CORPORATE_BROCHURE_PATH}
      target="_blank"
      rel="noopener"
      data-testid={testId}
      className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}
    >
      <FileDown /> Price brochure (PDF)
    </a>
  );
}

export function WhatsAppLink({ whatsapp, text, label, testId, onDark = false }: { whatsapp: string; text: string; label: string; testId?: string; onDark?: boolean }) {
  return (
    <a
      href={waLink(whatsapp, text)}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      className={onDark ? cn(buttonClass("outline", "lg"), "border-white/20 bg-white/10 text-primary-foreground hover:bg-white/15") : buttonClass("whatsapp", "md")}
    >
      <MessageCircle /> {label}
    </a>
  );
}

/** "What it costs": the rows come from the live catalog (lib/bulk-pages.ts). Hidden when the catalog has none. */
export function BulkPriceSection({ title, intro, caption, rows, footnote }: { title: string; intro: string; caption: string; rows: string[][]; footnote?: string }) {
  if (!rows.length) return null;
  return (
    <section id="prices" className="scroll-mt-20">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="mt-3 text-[15px] text-muted-foreground">{intro}</p>
      <div className="mt-4">
        <FactsTable testId="bulk-price-table" caption={caption} head={PRICE_TABLE_HEAD} rows={rows} />
      </div>
      {footnote && <p className="mt-3 text-sm text-muted-foreground">{footnote}</p>}
    </section>
  );
}

/** The existing corporate enquiry form, with this page's choices and path. */
export function BulkEnquirySection({ title, intro, kinds, page, whatsapp }: { title: string; intro: string; kinds: string[]; page: string; whatsapp?: string }) {
  return (
    <section id="enquiry" className="scroll-mt-24">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">{intro}</p>
      <CorporateForm teamWhatsapp={whatsapp} kinds={kinds} page={page} bulk />
    </section>
  );
}
