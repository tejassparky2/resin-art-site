import type { Metadata } from "next";
import { pageUpdatedAt } from "@/lib/page-dates";
import { guidePageLd } from "@/lib/structured-data";
import { ShortAnswer } from "@/components/site/short-answer";
import { bobbleheadAnswer } from "@/lib/answer-blocks";
import { pageShareMeta } from "@/lib/seo";
import { SparkyStyle, sparkyGuideMetadata } from "@/components/site/sparky-guides";
import { isSparky } from "@/lib/theme";
import { AnswerSection, deliveryLine, FactsTable, StyleLanding } from "@/components/site/style-landing";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { bobbleheadDescription, bobbleheadPriceRows, bobbleheadTitle } from "@/lib/landing-meta";
import { DEFAULT_SETTINGS, startingPrice } from "@/lib/site-types";
import { formatInr, withInches } from "@/lib/utils";
import { DeliveryAcrossIndia } from "@/components/site/delivery-india";

export const dynamic = "force-dynamic";

/**
 * "Bobblehead" searches (Google Trends India 2026: 25 vs 42 for "3d miniature").
 * Owner (1 Nov 2026): makes every style; priced as the solo/couple figurines.
 * Plan B6 (Dec 2026): a title of about 50 characters with the catalog price,
 * the answer, price and sizes on the first screen, and a price table.
 * SEO + GEO plan (7 Dec 2026): Search Console had "custom bobblehead india" at
 * position 9.6 but the two-word "bobble head india" at 32.5, and Google's
 * autocomplete lists couple, wedding, car and caricature variants the page
 * never named. The H1 now carries the searched phrase, and each variant has a
 * short honest answer. Nothing new is promised: the dashboard answer repeats
 * the page's own care note.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return sparkyGuideMetadata("/custom-bobblehead");
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const title = bobbleheadTitle(products);
  const description = bobbleheadDescription(products, settings.city || "Bengaluru", arrivalWindow(settings));
  return { title, description, alternates: { canonical: "/custom-bobblehead" }, ...pageShareMeta({ title, description, url: "/custom-bobblehead", siteName: settings.brandName }) };
}

export default async function Bobblehead() {
  if (isSparky()) return <SparkyStyle style="bobblehead" />;
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const solo = products.find((p) => p.id === "solo-figurine");
  const couple = products.find((p) => p.id === "couple-figurine");
  const soloFrom = solo ? startingPrice(solo) : null;
  const coupleFrom = couple ? startingPrice(couple) : null;
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  const priceRows = bobbleheadPriceRows(products);
  const sizes = priceRows.map((r) => withInches(r.label)).join(", ");
  const pl = settings.priceList;
  const prices = `${soloFrom ? `A single figure starts at ${formatInr(soloFrom)}` : ""}${soloFrom && coupleFrom ? ` and a couple at ${formatInr(coupleFrom)}` : !soloFrom && coupleFrom ? `A couple starts at ${formatInr(coupleFrom)}` : ""}`;

  return (
    <StyleLanding
      slug="custom-bobblehead"
      crumb="Custom bobblehead"
      pageLd={guidePageLd({ name: bobbleheadTitle(products), description: bobbleheadDescription(products, city, window), path: "/custom-bobblehead", products, about: ["solo-figurine", "couple-figurine"], dateModified: pageUpdatedAt("/custom-bobblehead") })}
      h1="Custom bobblehead from your photo, delivered across India"
      summaryTestId="bobblehead-summary"
      summary={`${settings.brandName} makes custom bobbleheads (bobble head figurines) from one photo: a big head that bobbles, a small body and a clear likeness.${prices ? ` ${prices}.` : ""}${sizes ? ` Sizes: ${sizes}.` : ""} Each one is 3D printed in multiple colours in ${city}, with a free name base and free delivery across India. You see a free design preview first. ${deliveryLine(window)}`}
      primary={{ href: "/studio?product=solo-figurine&style=bobblehead", label: "Free solo bobblehead preview" }}
      secondary={{ href: "/studio?product=couple-figurine&style=bobblehead", label: "Free couple bobblehead preview" }}
      upload={{ productId: "solo-figurine", style: "bobblehead" }}
      stickyBar={{
        previewHref: "/studio?product=solo-figurine&style=bobblehead",
        whatsapp: settings.whatsapp,
        waText: "Hi! I'd like a custom bobblehead from my photo.",
      }}
      steps={[
        { title: "Upload one clear photo", text: "Front-facing, face easy to see. Glasses, beard, curls and favourite outfits all carry over." },
        { title: "Choose the pose", text: "Tell the design chat if you have a pose or prop in mind, such as a bat, a laptop or a guitar." },
        { title: "See a free preview", text: "Change anything until it's right. Previews are free." },
        { title: "Order your size", text: "Add a name or a line for the free base and pay securely." },
        { title: "Printed and delivered", text: `Printed in multiple colours in ${city}, photographed for you, delivered free anywhere in India.` },
      ]}
      ideas={[
        { title: "Colleague or manager", text: "Your manager or a colleague in their trademark look, for a farewell or a promotion." },
        { title: "Birthday surprise", text: "A friend's bobblehead with their catchphrase on the base." },
        { title: "Sports fan", text: "In their team's colours with a bat or a ball, made chunky and sturdy." },
        { title: "Team set", text: "A bobblehead of everyone in the team: see our corporate gifts page for team orders." },
      ]}
      note={{
        title: "Best on a desk or a shelf",
        text: "Like all our prints it's best indoors, out of direct sun and heat (a car dashboard in summer is too hot). Dust it with a soft dry brush.",
      }}
      includes={[
        "A design made from your photo, with a free preview and changes until you're happy",
        "Multi-colour PLA+ print with no paint on it",
        "A free black base with a name or message",
        "Photos of the finished piece before it ships",
        "Free delivery to any address in India",
      ]}
      productLinks={[
        ...(solo ? [{ href: "/products/solo-figurine", label: "Solo sizes and prices" }] : []),
        ...(couple ? [{ href: "/products/couple-figurine", label: "Couple sizes and prices" }] : []),
      ]}
      faqs={[
        {
          question: "Can you make a custom bobblehead from my photo?",
          answer: "Yes. Start a bobblehead design above and upload a clear photo. You'll see a free preview and can ask for changes before ordering.",
        },
        {
          question: "How much does a custom bobble head cost in India?",
          answer: `${prices || "The price depends on the size"}. That price includes the design preview, the name base and delivery anywhere in India. There are no extra charges.`,
        },
        {
          question: "Can the head bobble?",
          // Owner, 2 Dec 2026: yes, the head bobbles.
          answer: "Yes, the head bobbles. Ask for the bobblehead look in the design chat or on WhatsApp, and you'll see your design in the free preview before you order.",
        },
        {
          question: "Can you make a couple bobblehead?",
          answer: `Yes. Send a photo of the two of you, or one photo of each, and ask for the bobblehead look. Both figures stand on one base with your names.${coupleFrom ? ` A couple starts at ${formatInr(coupleFrom)}.` : ""}`,
        },
        {
          question: "How many photos do you need?",
          answer: "One clear, front-facing photo per person is enough. You can upload up to four photos if you want to show the hairstyle or the outfit better.",
        },
        {
          question: "Do you make wedding couple bobbleheads?",
          answer: "Yes. Send a photo of the two of you in your wedding outfits and ask for the bobblehead look. Both figures stand on one base, with your names or the date on it, and you approve the free preview before you order.",
        },
        {
          question: "Is a bobblehead the same as a 3D caricature?",
          answer: "Almost. Both make the head bigger and keep the person's trademark look. A caricature is usually a drawing; a bobblehead is a small 3D figure. Ours is designed from your photo and 3D printed in multiple colours, and the colour comes from the filament.",
        },
        {
          question: "Can I keep a personalised bobblehead on my car dashboard?",
          answer: "We don't recommend it. Like all our prints it's best indoors, out of direct sun and heat, and a car dashboard in summer is too hot. It's made for a desk or a shelf.",
        },
        { question: "How long does it take?", answer: deliveryLine(window) },
        {
          question: "Can you make bobbleheads for our whole team?",
          answer: `Yes: one photo per person.${pl?.corporateEach && pl?.corporateMinQty ? ` Team orders of ${pl.corporateMinQty} or more are ${formatInr(pl.corporateEach)} each.` : ""} See the corporate gifts page or ask on WhatsApp.`,
        },
      ]}
      related={[
        { href: "/corporate-gifts", label: "Corporate & team gifts" },
        { href: "/custom-anime-figurine", label: "Anime-style figurine" },
        { href: "/gifts/birthday", label: "Birthday gifts" },
        { href: "/gifts/retirement-farewell", label: "Farewell & retirement gifts" },
        { href: "/3d-miniature-price-in-india", label: "Prices in India" },
        { href: "/3d-miniature-from-photo", label: "How a 3D miniature is made from a photo" },
        // All-India lift (14 Dec 2026): the customer-question guides.
        { href: "/guides/bobblehead-full-body-or-bust", label: "Bobblehead, full body or bust: which style" },
        { href: "/guides/3d-miniature-size-guide", label: "Which size to choose" },
        { href: "/guides/what-happens-after-you-order", label: "What happens after you order" },
      ]}
    >
      <ShortAnswer answer={bobbleheadAnswer({ brand: settings.brandName, city, products, window })} />
      <AnswerSection id="couple" title="Couple and wedding bobbleheads" link={{ href: "/cake-topper", label: "A figure for the cake: wedding and engagement cake toppers" }}>
        A couple bobblehead puts the two of you on one base with your names on it.{coupleFrom ? ` It starts at ${formatInr(coupleFrom)}, delivery included.` : ""} Send one photo together or one of each person, in everyday clothes or in your wedding outfits, and ask for the bobblehead look. People order them for anniversaries, weddings and as a gift for newly married friends.
      </AnswerSection>
      <AnswerSection id="caricature" title="3D caricature or bobblehead?" link={solo ? { href: "/products/solo-figurine", label: "Natural proportions instead: custom 3D figurine of one person" } : undefined}>
        A bobblehead is the 3D version of a caricature: a big head, a small body and the look everyone knows the person by, such as the glasses, the beard or the grin. Ours is designed from a photo and 3D printed in multiple colours in {city}, and you see the free preview before you pay. If you&apos;d rather keep natural proportions, ask for a regular figurine.
      </AnswerSection>
      {priceRows.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">Bobblehead prices and sizes</h2>
          <p className="mt-3 text-[15px] text-muted-foreground">
            A bobblehead-style figure costs the same as our solo and couple figurines. The height is the figure itself; the free name base adds 3–4 cm. Delivery across India is included.
          </p>
          <div className="mt-4">
            <FactsTable
              testId="bobblehead-prices"
              caption="Custom bobblehead prices by size, solo and couple"
              head={["Size", "Solo (1 person)", "Couple (2 people)"]}
              rows={priceRows.map((r) => [withInches(r.label), r.solo ? formatInr(r.solo) : "Ask us", r.couple ? formatInr(r.couple) : "Ask us"])}
            />
          </div>
        </section>
      )}
      {/* All-India lift (14 Dec 2026): "bobble head india" searches; every city by name, one honest delivery time. */}
      <DeliveryAcrossIndia facts={{ brand: settings.brandName, city, window }} />
    </StyleLanding>
  );
}
