import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Sparkles } from "lucide-react";
import { BrochureLink, BulkEnquirySection, BulkPriceSection, HeroLink, HeroOutlineLink, WhatsAppLink } from "@/components/site/bulk-page-parts";
import { AnswerSection, StyleLanding } from "@/components/site/style-landing";
import { AWARDS_PATH, awardsContent } from "@/lib/bulk-pages";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { ownDatePlan } from "@/lib/occasions";
import { pageShareMeta } from "@/lib/seo";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

/**
 * Employee award mementos: the winner's own figure (plan of 3 Dec 2026,
 * page 4). Yours3D only (Sparky redirects to /corporate-gifts). Trophies
 * without a figure are "quoted by the team" (owner, 3 Dec 2026). Nothing
 * about monthly awards at the bulk price: not confirmed.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const c = awardsContent(products, { brandName: settings.brandName, city: settings.city || "Bengaluru", window: arrivalWindow(settings) });
  return {
    title: c.title,
    description: c.description,
    alternates: { canonical: AWARDS_PATH },
    ...pageShareMeta({ title: c.title, description: c.description, url: AWARDS_PATH, siteName: settings.brandName }),
  };
}

const KINDS = ["Award figurines of the winners", "Trophies and awards", "Mix of these", "Something else"];

export default async function AwardMementos() {
  if (isSparky()) notFound();
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const city = settings.city || "Bengaluru";
  const window = arrivalWindow(settings);
  const c = awardsContent(products, { brandName: settings.brandName, city, window });
  const whatsapp = settings.whatsapp || undefined;
  const own = ownDatePlan(window);
  const hasSolo = products.some((p) => p.id === "solo-figurine");

  return (
    <StyleLanding
      slug={AWARDS_PATH.slice(1)}
      crumb="Employee award mementos"
      h1="Award mementos with the winner on top"
      summary={c.summary}
      summaryTestId="awards-summary"
      primary={{ href: "#enquiry", label: "Get a quote" }}
      stickyBar={{
        previewHref: hasSolo ? "/studio?product=solo-figurine" : "/studio",
        whatsapp: settings.whatsapp,
        waText: "Hi! We'd like award figurines for our employees. Number of awards: ",
      }}
      actions={
        <>
          <HeroLink href="#enquiry" testId="awards-quote">Get a quote</HeroLink>
          <BrochureLink testId="awards-brochure" />
          {whatsapp && <WhatsAppLink onDark whatsapp={whatsapp} text="Hi! We'd like award figurines for our employees. Number of awards: " label="WhatsApp us" />}
          <HeroOutlineLink href={hasSolo ? "/studio?product=solo-figurine" : "/studio"}>
            <Sparkles /> Design one free
          </HeroOutlineLink>
        </>
      }
      ideasTitle="Awards it works for"
      ideas={c.ideas}
      steps={[
        { title: "Tell us the awards", text: "How many, the date, and the text for each base, through the form or WhatsApp." },
        { title: "Send the winners' photos", text: "One clear photo of each winner, facing the camera." },
        { title: "Approve every design", text: "We send a preview of each winner. Changes are free until you approve." },
        { title: "Pay and we print", text: "Printing starts once the designs are approved and the order is paid in full." },
        { title: "Delivered", text: `Printed in multiple colours in ${city}, photographed for you, and delivered across India.` },
      ]}
      includes={[
        "A figure of each winner from their photo, with a preview before printing",
        "Multi-colour 3D print in PLA+ filament (no paint)",
        "A free black base with the award name, the winner's name or the year",
        "A prop like a trophy in the winner's hand, shown in the preview",
        "Free delivery across India",
      ]}
      productLinks={hasSolo ? [{ href: "/products/solo-figurine", label: "Figure sizes and prices" }] : []}
      faqs={c.faqs}
      related={[
        { href: "/corporate-gifts", label: "Corporate gifts" },
        { href: "/bulk-3d-miniatures", label: "Bulk 3D miniatures" },
        { href: "/gifts/retirement-farewell", label: "Retirement and farewell gifts" },
        { href: "/custom-bobblehead", label: "Bobblehead style" },
        { href: "/3d-miniature-price-in-india", label: "Prices in India" },
      ]}
    >
      <BulkPriceSection
        title="What an award figure costs"
        intro="Prices from our catalog, with the base text and delivery across India included. The bulk price applies by itself in the cart."
        caption="Award figure prices"
        rows={c.priceRows}
      />

      {c.sections.map((s) => (
        <AnswerSection key={s.id} id={s.id} title={s.title}>
          {s.text}
        </AnswerSection>
      ))}

      <section id="farewell" className="scroll-mt-20">
        <h2 className="text-2xl font-semibold">Farewell and retirement</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          For one colleague who is leaving, see our{" "}
          <Link href="/gifts/retirement-farewell" className="font-semibold text-accent underline underline-offset-4">retirement and farewell gift ideas</Link>.
        </p>
      </section>

      <section className="rounded-3xl border border-border bg-surface p-6" data-testid="awards-dates">
        <h2 className="text-xl font-semibold">Plan your dates</h2>
        <p className="mt-2 text-[15px]">
          {own ? (
            <>
              <span className="font-semibold">Order at least {own.daysAhead} days before your event.</span> An order placed today is safe for an event on or after{" "}
              <span className="font-semibold">{formatDay(own.safeFrom)}</span>.
            </>
          ) : (
            <span className="font-semibold">Each figure is made to order, so order as early as you can.</span>
          )}
        </p>
        <p className="mt-2 text-[15px] text-muted-foreground">For a large set of awards or a close date, check the date with us on WhatsApp before you order.</p>
      </section>

      <BulkEnquirySection
        title="Get a quote"
        intro="Tell us how many awards, the date and the text for the bases. A rough number is fine. We reply on WhatsApp."
        kinds={KINDS}
        page={AWARDS_PATH}
        whatsapp={whatsapp}
      />
    </StyleLanding>
  );
}
