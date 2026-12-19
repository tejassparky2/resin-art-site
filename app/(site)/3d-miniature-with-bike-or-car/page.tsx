import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShortAnswer } from "@/components/site/short-answer";
import { AnswerSection, deliveryLine, FactsTable, StyleLanding } from "@/components/site/style-landing";
import { vehicleAnswer } from "@/lib/answer-blocks";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { personVehicleFacts, VEHICLE_TITLE, vehicleDescription } from "@/lib/landing-meta";
import { pageUpdatedAt } from "@/lib/page-dates";
import { pageShareMeta } from "@/lib/seo";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { guidePageLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { formatInr, withInches } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Yours3D-only national landing page for "3D miniature with bike / car" (SEO Exp 3, Dec 2026).
 * Uses the owner's live price list (settings.priceList.personVehicleBase — same source as the studio
 * order card for person-vehicle-figurine). No Product markup because it is ordered in /studio rather
 * than a fixed /products/<id> page.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return {};
  const settings = await getSettings().catch(() => DEFAULT_SETTINGS);
  const window = arrivalWindow(settings);
  const description = vehicleDescription(settings.priceList, settings.city || "Bengaluru", window);
  return {
    title: VEHICLE_TITLE,
    description,
    alternates: { canonical: "/3d-miniature-with-bike-or-car" },
    ...pageShareMeta({ title: VEHICLE_TITLE, description, url: "/3d-miniature-with-bike-or-car", siteName: settings.brandName }),
  };
}

export default async function MiniatureWithVehicle() {
  if (isSparky()) notFound();
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  const facts = personVehicleFacts(settings.priceList);
  const from = facts?.sizes[0]?.priceInr ?? null;
  const sizesText = facts ? facts.sizes.map((z) => withInches(z.label)).join(", ") : "";
  const desc = vehicleDescription(settings.priceList, city, window);

  return (
    <StyleLanding
      slug="3d-miniature-with-bike-or-car"
      crumb="Miniature with bike or car"
      pageLd={guidePageLd({
        name: VEHICLE_TITLE,
        description: desc,
        path: "/3d-miniature-with-bike-or-car",
        products,
        about: ["solo-figurine"],
        dateModified: pageUpdatedAt("/3d-miniature-with-bike-or-car"),
      })}
      h1="Custom 3D miniature with your bike or car, made from a photo"
      summaryTestId="vehicle-summary"
      summary={`${settings.brandName} turns your photo into a multi-colour 3D printed miniature of one person standing beside or seated on their motorcycle, scooter or car, made in ${city}.${from ? ` One person with a bike or car starts at ${formatInr(from)}` : ""}${sizesText ? ` (${sizesText})` : ""}. You see a free design preview before you pay, with a free name base and free delivery across India. ${deliveryLine(window)}`}
      primary={{ href: "/studio", label: "Design with my bike or car" }}
      secondary={{ href: "/3d-miniature-price-in-india", label: "See all miniature prices" }}
      stickyBar={{
        previewHref: "/studio",
        whatsapp: settings.whatsapp,
        waText: "Hi! I'd like a 3D miniature with a bike or car from my photo.",
      }}
      note={{
        title: "How fine vehicle details print",
        text: "Multi-colour FDM printing in PLA+ works best with sturdy shapes and solid colours. Thin spokes, wing mirrors, tiny brand badges and fine number-plate lettering are simplified into clean, thicker shapes so nothing snaps in transit, and you check the look in your free preview first.",
      }}
      steps={[
        { title: "Upload the photos", text: "Send one clear photo of the person's face plus one or two clear photos of the bike, scooter or car (front three-quarter and side views work best)." },
        { title: "Pick the pose", text: "Tell the design chat how you want them: standing beside the ride, seated on the bike, holding a helmet or leaning on the bonnet." },
        { title: "Approve the free preview", text: "The studio shows your design in about two minutes. Ask for changes to colours, riding jacket, helmet or pose until it looks right." },
        { title: "Choose your size and base text", text: "Pick Small, Standard, Large or XL, add a name, bike name or date for the free black base, and pay securely before we print." },
        { title: "Printed and delivered across India", text: `We 3D print it in multi-colour PLA+ in ${city}, send you photos of the finished piece on WhatsApp, and ship it free anywhere in India.` },
      ]}
      ideasTitle="Popular bike & car miniature ideas"
      ideas={[
        { title: "Rider on their motorcycle", text: "Cruiser, bullet, sports bike or touring motorcycle with riding jacket, boots and helmet held under the arm so the face stays clear." },
        { title: "Standing beside their car", text: "A birthday or new-car gift: the owner standing next to their hatchback, sedan or SUV in the exact paint colour." },
        { title: "Helmet and riding gear", text: "Match their riding jacket, gloves or jersey colours. Keeping the helmet in hand or on the seat shows their face clearly." },
        { title: "Scooter & everyday ride", text: "A desk miniature of a friend, sibling or parent on the scooter they ride every day." },
        { title: "Birthday gift for husband or boyfriend", text: "Put their name, the bike's nickname or its registration year on the free black base." },
        { title: "Bobblehead rider look", text: "Want a playful big-head style beside the bike or car? Ask for the bobblehead look in the design chat." },
      ]}
      includes={[
        "A custom design made from your photos, with a free preview and changes until you're happy",
        "Multi-colour FDM 3D print in PLA+ filament with no paint and no resin, so it's washable and won't peel",
        "A free 3–4 cm black display base with your name, bike name or short message",
        "Photos of the finished piece on WhatsApp before it leaves Bengaluru",
        "Free delivery to any address in India",
      ]}
      productLinks={[
        { href: "/products/solo-figurine", label: "Solo figurine (person only)" },
        { href: "/3d-miniature-price-in-india", label: "Full price list in India" },
      ]}
      faqs={[
        {
          question: "How much does a 3D miniature with a bike or car cost?",
          answer: facts
            ? `One person with a bike, scooter or car is ${facts.sizes.map((z) => `${formatInr(z.priceInr)} for ${withInches(z.label)}`).join(", ")}. The free design preview, black name base and delivery across India are all included.`
            : "It's priced by size from our studio price list, with a free design preview, name base and free delivery across India.",
        },
        {
          question: "Do I need one photo of the person with the bike or car, or can I send separate photos?",
          answer: "Either works. You can upload one photo of them with the vehicle, or separate photos of the person and the bike or car, and describe the pose in the design chat.",
        },
        {
          question: "Which size should I choose for a miniature with a bike or car?",
          answer: "Standard (15 cm / 5.9 in), Large (18 cm / 7.1 in) or XL (20 cm / 7.9 in) gives more room for both the face and the vehicle details. Small (13 cm / 5.1 in) works well for a compact desk display.",
        },
        {
          question: "Can two people be on one bike or beside a car?",
          answer: "The fixed prices on this page are for one person with one vehicle. For a couple with a bike or car, start in the studio or message us on WhatsApp and our team will confirm a custom quote.",
        },
        {
          question: "Will small brand logos and thin spokes appear on the miniature?",
          answer: "Very thin spokes, mirrors and tiny badges don't print cleanly at miniature size, so we simplify them into solid, sturdy shapes in matching colours. You check and approve the preview before we print.",
        },
        {
          question: "How long does delivery take across India?",
          answer: `${deliveryLine(window)} Every piece is made to order in ${city}, and we send finished photos on WhatsApp before shipping.`,
        },
      ]}
      related={[
        { href: "/gifts/for-husband", label: "Gifts for husband" },
        { href: "/gifts/for-boyfriend", label: "Gifts for boyfriend" },
        { href: "/gifts/birthday", label: "Birthday gifts" },
        { href: "/custom-bobblehead", label: "Custom bobblehead" },
        { href: "/3d-miniature-comparison", label: "PLA+ vs hand-painted & resin" },
        { href: "/recent-orders", label: "Recent finished orders" },
      ]}
    >
      <ShortAnswer answer={vehicleAnswer({ brand: settings.brandName, city, products, window }, settings.priceList)} />

      {facts && (
        <section>
          <h2 className="text-2xl font-semibold">Person + bike or car sizes and prices</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            One person with their motorcycle, scooter or car on one base. Heights are for the figure; the free black base adds 3–4 cm, and delivery across India is included.
          </p>
          <div className="mt-4">
            <FactsTable
              testId="vehicle-prices"
              caption="Person with bike or car miniature sizes and prices"
              head={["Size", "Person + bike or car"]}
              rows={facts.sizes.map((z) => [withInches(z.label), formatInr(z.priceInr)])}
            />
          </div>
        </section>
      )}

      <AnswerSection title="Photo tips for a bike or car miniature" link={{ href: "/3d-miniature-from-photo", label: "See full photo guide" }}>
        Send one well-lit front photo where the person&apos;s face is clear (without a closed visor covering the face), plus one or two clear photos of the motorcycle, scooter or car showing its main colour and shape. If the photo was taken at night or in shadow, tell the design chat the exact paint colour you want. You approve everything in the free preview before printing.
      </AnswerSection>
    </StyleLanding>
  );
}
