import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, MessageCircle } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listFaqs, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { faqSections } from "@/lib/faq-page";
import { withShareCard } from "@/lib/seo";
import { breadcrumbLd, faqLd, jsonLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

const META: Metadata = {
  title: "3D Miniature FAQ: Photo, Price, Sizes, Payment & Delivery in India",
  description:
    "Answers before you order a custom 3D miniature from your photo: which photo works, free design preview and changes, sizes in cm and inches, prices, payment, delivery across India and damage cover.",
  alternates: { canonical: "/faq" },
};

export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Not found", robots: { index: false } };
  return withShareCard(META, "/faq");
}

/** Every buyer question in one place (19 Dec 2026). The header's FAQ link still jumps to the short home list. */
export default async function FaqPage() {
  if (isSparky()) notFound();
  const [s, products, owner] = await Promise.all([getSettings(), listProducts(), listFaqs()]);
  const city = s.city || "Bengaluru";
  const w = arrivalWindow(s);
  const sections = faqSections({
    brand: s.brandName,
    city,
    products,
    window: w ? { minDays: w.minDays, maxDays: w.maxDays } : null,
    ownerFaqs: owner.map((f) => ({ question: f.question, answer: f.answer })),
  });
  const all = sections.flatMap((x) => x.faqs);
  const ld = [faqLd(all), breadcrumbLd([{ name: "Home", path: "/" }, { name: "FAQ", path: "/faq" }])];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
        <h1 className="text-3xl font-semibold text-balance sm:text-4xl">3D miniature from your photo: your questions, answered</h1>
        <p className="mt-3 text-muted-foreground">
          Everything people ask us before ordering: the photo, the free design preview, sizes in cm and inches, price, payment and delivery across India. Still unsure? Ask us on WhatsApp.
        </p>
        <nav aria-label="FAQ topics" className="mt-6 flex flex-wrap gap-2">
          {sections.map((x) => (
            <a key={x.id} href={`#${x.id}`} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
              {x.title}
            </a>
          ))}
        </nav>

        {sections.map((x) => (
          <div key={x.id} id={x.id} className="mt-10 scroll-mt-20" data-testid="faq-section">
            <h2 className="text-2xl font-semibold">{x.title}</h2>
            <div className="mt-4 space-y-3">
              {x.faqs.map((f) => (
                <details key={f.question} className="group rounded-2xl border border-border bg-background px-5 open:bg-surface">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {f.question}
                    <ChevronDown className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-180" />
                  </summary>
                  <p className="pb-5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        ))}

        <div className="mt-12 rounded-2xl border border-border bg-surface p-6">
          <p className="font-semibold">Read the full policies</p>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li><Link className="text-primary underline underline-offset-4" href="/shipping-policy">Shipping</Link></li>
            <li><Link className="text-primary underline underline-offset-4" href="/refund-policy">Refunds and cancellation</Link></li>
            <li><Link className="text-primary underline underline-offset-4" href="/terms">Terms</Link></li>
            <li><Link className="text-primary underline underline-offset-4" href="/3d-miniature-price-in-india">Prices</Link></li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/studio" className={buttonClass("primary", "lg")}>Get a free preview</Link>
            <a href={waLink(s.whatsapp, "Hi! I have a question:")} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg")}>
              <MessageCircle className="size-5" /> Ask on WhatsApp
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
