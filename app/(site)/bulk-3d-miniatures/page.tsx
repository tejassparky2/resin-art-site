import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Sparkles } from "lucide-react";
import { BrochureLink, BulkEnquirySection, BulkPriceSection, HeroLink, HeroOutlineLink, WhatsAppLink } from "@/components/site/bulk-page-parts";
import { Showcase } from "@/components/site/showcase";
import { AnswerSection, StyleLanding } from "@/components/site/style-landing";
import { BULK_MINIATURES_PATH, bulkMiniaturesContent, bulkRows } from "@/lib/bulk-pages";
import { serviceOfferLd } from "@/lib/structured-data";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { pageShareMeta } from "@/lib/seo";
import { showcaseFor } from "@/lib/showcase";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

/**
 * Bulk 3D miniatures for groups that aren't companies (plan of 3 Dec 2026,
 * page 3). Yours3D only (Sparky redirects to /corporate-gifts). Prices from
 * the live catalog: the bulk price is what the cart charges for 10 or more of
 * the same product and size. No sample price and no lead time for big orders:
 * not confirmed.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const c = bulkMiniaturesContent(products, { brandName: settings.brandName, city: settings.city || "Bengaluru", window: arrivalWindow(settings) });
  return {
    title: c.title,
    description: c.description,
    alternates: { canonical: BULK_MINIATURES_PATH },
    ...pageShareMeta({ title: c.title, description: c.description, url: BULK_MINIATURES_PATH, siteName: settings.brandName }),
  };
}

const KINDS = ["Figurines for a group", "Couple figurines", "Award figurines", "Photo keychains", "Something else"];

export default async function BulkMiniatures() {
  if (isSparky()) notFound();
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const city = settings.city || "Bengaluru";
  const c = bulkMiniaturesContent(products, { brandName: settings.brandName, city, window: arrivalWindow(settings) });
  const whatsapp = settings.whatsapp || undefined;
  const hasSolo = products.some((p) => p.id === "solo-figurine");
  // Compete plan, 7 Dec 2026: the bulk prices in the table as machine-readable offers (live catalog: price per piece and minimum).
  const serviceLd = serviceOfferLd({
    name: "Bulk 3D miniatures from photos",
    serviceType: "Bulk custom 3D printed miniatures for groups",
    description: c.description,
    path: BULK_MINIATURES_PATH,
    offers: bulkRows(products, ["solo-figurine", "couple-figurine"]).flatMap((r) =>
      r.bulkEach && r.bulkMinQty ? [{ name: `${r.product}, ${r.size}`, priceInr: r.bulkEach, minQty: r.bulkMinQty }] : [],
    ),
  });

  return (
    <StyleLanding
      slug={BULK_MINIATURES_PATH.slice(1)}
      pageLd={serviceLd}
      crumb="Bulk 3D miniatures"
      h1="3D miniatures for the whole group, one photo each"
      summary={c.summary}
      summaryTestId="bulk-minis-summary"
      primary={{ href: "/studio", label: "Try one face free" }}
      stickyBar={{
        previewHref: hasSolo ? "/studio?product=solo-figurine" : "/studio",
        whatsapp: settings.whatsapp,
        waText: "Hi! We'd like 3D miniatures for our group. Number of people: ",
      }}
      actions={
        <>
          <HeroLink href={hasSolo ? "/studio?product=solo-figurine" : "/studio"} testId="bulk-minis-studio">
            <Sparkles /> Try one face free
          </HeroLink>
          <HeroOutlineLink href="#enquiry" testId="bulk-minis-quote">Get a group quote</HeroOutlineLink>
          <BrochureLink testId="bulk-minis-brochure" />
          {whatsapp && <WhatsAppLink onDark whatsapp={whatsapp} text="Hi! We'd like 3D miniatures for our group. Number of people: " label="WhatsApp us" />}
        </>
      }
      ideasTitle="Who orders in bulk"
      ideas={c.groups}
      steps={[
        { title: "Try one face", text: "Upload one person's photo in the design studio and see a free preview of the style." },
        { title: "Send everyone's photos", text: "For 10 to 20 people, add each person in the cart. For more, send the photos through the form or WhatsApp." },
        { title: "Approve every design", text: "We send a preview of each person. Changes are free until you approve." },
        { title: "Pay and we print", text: "Printing starts once every design is approved and the order is paid in full." },
        { title: "Delivered", text: `Printed in multiple colours in ${city}, photographed for you, and delivered across India.` },
      ]}
      includes={[
        "A design of each person from their photo, with a preview before printing",
        "Multi-colour 3D print with no paint layer, so there is nothing to peel",
        "A free black base with each person's name or a short line",
        "Photos of the finished pieces before they ship",
        "Free delivery across India",
      ]}
      productLinks={[
        ...(hasSolo ? [{ href: "/products/solo-figurine", label: "Single figurine sizes and prices" }] : []),
        ...(products.some((p) => p.id === "couple-figurine") ? [{ href: "/products/couple-figurine", label: "Couple figurine sizes and prices" }] : []),
      ]}
      faqs={c.faqs}
      related={[
        { href: "/corporate-gifts", label: "Corporate gifts" },
        { href: "/employee-award-mementos", label: "Employee award mementos" },
        { href: "/3d-printed-return-gifts", label: "Return gifts" },
        { href: "/gifts/retirement-farewell", label: "Farewell gifts" },
        { href: "/3d-miniature-from-photo", label: "How a miniature is made" },
        { href: "/3d-miniature-price-in-india", label: "Prices in India" },
      ]}
    >
      <BulkPriceSection
        title="What a group order costs"
        intro="Prices from our catalog, with the name base and delivery across India included. The bulk price applies by itself in the cart."
        caption="Bulk 3D miniature prices"
        rows={c.priceRows}
      />

      {c.sections.map((s) => (
        <AnswerSection key={s.id} id={s.id} title={s.title}>
          {s.text}
        </AnswerSection>
      ))}

      <section className="rounded-3xl border border-border bg-surface p-6">
        <h2 className="text-xl font-semibold">Ordering for a company?</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">
          Team gifts, year-end gifts and welcome gifts for new joiners are on our{" "}
          <Link href="/corporate-gifts" className="font-semibold text-accent underline underline-offset-4">corporate gifts page</Link>.
        </p>
      </section>

      <Showcase sets={showcaseFor("solo-figurine").concat(showcaseFor("couple-figurine"))} heading="Real pieces from the studio" />

      <BulkEnquirySection
        title="Get a group quote"
        intro="Tell us how many people, the size and the date. A rough number is fine. We reply on WhatsApp."
        kinds={KINDS}
        page={BULK_MINIATURES_PATH}
        whatsapp={whatsapp}
      />
    </StyleLanding>
  );
}
