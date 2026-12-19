import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HeroLink, HeroOutlineLink, WhatsAppLink } from "@/components/site/bulk-page-parts";
import { AnswerSection, StyleLanding } from "@/components/site/style-landing";
import { getSettings } from "@/lib/data/site";
import { pageUpdatedAt } from "@/lib/page-dates";
import { NAME_PLATE_PATH, NAME_PLATE_TITLE, namePlateDescription } from "@/lib/print-catalog";
import { pageShareMeta } from "@/lib/seo";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { guidePageLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

const WA_TEXT = "Hi! I'd like a 3D printed name plate. Name / text: ";

/**
 * 3D printed name plates for home and desk (keyword plan, 7 Dec 2026). Owner,
 * 7 Dec 2026: "we make name plates for home and desk", no price yet, so every
 * one is quoted on WhatsApp. Yours3D only (Sparky redirects to its printing
 * page). No size chart, price, fixing method or outdoor claim: none is
 * confirmed. The 25 cm figure is the printers' one-piece limit from
 * /3d-printing-service; the desk plate with a mini figure is from the owner's
 * corporate list (/corporate-gifts).
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  const settings = await getSettings().catch(() => DEFAULT_SETTINGS);
  const description = namePlateDescription(settings.city || "Bengaluru");
  return {
    title: NAME_PLATE_TITLE,
    description,
    alternates: { canonical: NAME_PLATE_PATH },
    ...pageShareMeta({ title: NAME_PLATE_TITLE, description, url: NAME_PLATE_PATH, siteName: settings.brandName }),
  };
}

export default async function NamePlate() {
  if (isSparky()) notFound();
  const settings = await getSettings();
  const city = settings.city || "Bengaluru";
  const whatsapp = settings.whatsapp || undefined;

  return (
    <StyleLanding
      slug={NAME_PLATE_PATH.slice(1)}
      crumb="3D printed name plate"
      pageLd={guidePageLd({ name: NAME_PLATE_TITLE, description: namePlateDescription(city), path: NAME_PLATE_PATH, products: [], dateModified: pageUpdatedAt(NAME_PLATE_PATH) })}
      h1="3D printed name plates for your home and your desk"
      summaryTestId="name-plate-summary"
      summary={`${settings.brandName} makes custom 3D printed name plates: a name plate for your home, and a desk name plate for the office or study table. Each one is printed to order in ${city} in multi-colour PLA+, so the colours are in the print and nothing is painted. Send the name on WhatsApp for a free quote. We deliver anywhere in India.`}
      primary={{ href: "/contact", label: "Get a free quote" }}
      actions={
        <>
          {whatsapp ? (
            <WhatsAppLink whatsapp={whatsapp} text={WA_TEXT} label="Get a free quote on WhatsApp" testId="name-plate-whatsapp" onDark />
          ) : (
            <HeroLink href="/contact">Get a free quote</HeroLink>
          )}
          <HeroOutlineLink href="/3d-printing-service#what-we-print">Everything we 3D print</HeroOutlineLink>
        </>
      }
      stickyBar={{ previewHref: "/3d-printing-service#what-we-print", previewLabel: "What we print", whatsapp: settings.whatsapp, waText: WA_TEXT }}
      steps={[
        { title: "Send the name", text: "Message us on WhatsApp with the name or text, whether it is for your home or a desk, and the colours you like. A sketch or a photo of a style you like helps." },
        { title: "Get a free quote", text: "We reply with the price and the time it will take. Nothing is charged for the quote." },
        { title: "See the design", text: "We show you the design before we print, and you can ask for changes." },
        { title: "Printed and delivered", text: `Your name plate is 3D printed in ${city} and delivered to any address in India.` },
      ]}
      ideasTitle="Name plate ideas"
      ideas={[
        { title: "Family name for the home", text: "Your family name or the name of the house, in the colours you pick." },
        { title: "Flat or house number", text: "The name with your flat or house number on the same plate." },
        { title: "Desk name plate", text: "Your name, and your designation if you like, for the office desk or the reception counter." },
        { title: "Desk name plate with a mini you", text: "A desk name plate with a small 3D figure of the person standing on it, made from their photo." },
        { title: "Kids' room or study table", text: "A child's name in bright colours for their room or the study table." },
        { title: "For a whole team", text: "Desk name plates for everyone in the office. Send the list of names and we quote for all of them." },
      ]}
      includes={[
        "A name plate made to order with your name or text",
        "Multi-colour 3D print in PLA+, each colour printed in its own filament",
        "A free quote on WhatsApp before you decide",
        "The design shown to you before we print",
        "Delivery to any address in India",
      ]}
      productLinks={[
        { href: "/3d-printing-service", label: "Our 3D printing service" },
        { href: "/corporate-gifts", label: "Name plates for a team" },
      ]}
      faqs={[
        {
          question: "How much does a 3D printed name plate cost?",
          answer: "Every name plate is quoted, because the price depends on the size, the number of letters and the colours. Send the name on WhatsApp and we reply with a free quote.",
        },
        {
          question: "Do you make name plates for the home and for the desk?",
          answer: "Yes, both. Tell us where it will go, the name or text, and the colours you like, and we design it for that use.",
        },
        {
          question: "Is the name plate painted?",
          answer: "No. It is 3D printed in multi-colour PLA+, so each colour is its own material and nothing is painted on.",
        },
        {
          question: "How big can it be?",
          answer: "One printed piece can be up to about 25 cm. Tell us the size you have in mind and we'll say what is possible when we quote.",
        },
        {
          question: "Can I see it before it is printed?",
          answer: "Yes. We show you the design first and print only after you say it's right.",
        },
        {
          question: `Do you deliver outside ${city}?`,
          answer: `Yes. Name plates are made in ${city} and delivered to any address in India.`,
        },
        {
          question: "Can you make desk name plates for a whole office?",
          answer: "Yes. Send the list of names on WhatsApp and we quote for all of them together. A desk name plate can also carry a small 3D figure of the person, made from their photo.",
        },
      ]}
      related={[
        { href: "/3d-printing-service", label: "3D printing service" },
        { href: "/corporate-gifts", label: "Corporate gifts" },
        { href: "/employee-award-mementos", label: "Employee award mementos" },
        { href: "/3d-miniature-from-photo", label: "3D miniature from photo" },
        { href: "/products", label: "All products" },
      ]}
    >
      <AnswerSection id="home" title="Name plate for home">
        A 3D printed name plate for your home carries your family name, the name of the house, or the flat number, in the colours you choose. It is printed in multi-colour PLA+, so the letters and the background are different colours of the same print, with no paint. Tell us the name, the colours and where it will go, and we send a quote and a design to approve.
      </AnswerSection>

      <AnswerSection id="desk" title="Desk name plate" link={{ href: "/corporate-gifts", label: "Name plates and gifts for a team" }}>
        A desk name plate stands on an office desk, a reception counter or a study table, with the name and, if you like, the designation. As a gift, it can carry a small 3D figure of the person, made from their photo. One name plate or one for every desk in the office: send the names on WhatsApp for a quote.
      </AnswerSection>
    </StyleLanding>
  );
}
