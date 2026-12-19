import type { Metadata } from "next";
import { pageUpdatedAt } from "@/lib/page-dates";
import { guidePageLd } from "@/lib/structured-data";
import { pageShareMeta } from "@/lib/seo";
import { MessageCircle } from "lucide-react";
import { SparkyStyle, sparkyGuideMetadata } from "@/components/site/sparky-guides";
import { isSparky } from "@/lib/theme";
import { AnswerSection, deliveryLine, FactsTable, StyleLanding } from "@/components/site/style-landing";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { CAKE_TOPPER_TITLE, cakeTopperDescription } from "@/lib/landing-meta";
import { ownDatePlan } from "@/lib/occasions";
import { DEFAULT_SETTINGS, startingPrice } from "@/lib/site-types";
import { formatInr, waLink, withInches } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * The wedding and engagement topper page (plan B3, Dec 2026). No size-for-cake
 * table: the topper's weight and base width aren't confirmed. Nothing about
 * rush orders either; a close date goes to WhatsApp for an honest answer.
 * Owner (1 Nov 2026): makes every style and product; cake toppers are made as the couple/solo figurines.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return sparkyGuideMetadata("/cake-topper");
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const description = cakeTopperDescription(products, settings.city || "Bengaluru");
  return {
    title: CAKE_TOPPER_TITLE,
    description,
    alternates: { canonical: "/cake-topper" },
    ...pageShareMeta({ title: CAKE_TOPPER_TITLE, description, url: "/cake-topper", siteName: settings.brandName }),
  };
}

export default async function CakeTopper() {
  if (isSparky()) return <SparkyStyle style="topper" />;
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const couple = products.find((p) => p.id === "couple-figurine");
  const solo = products.find((p) => p.id === "solo-figurine");
  const coupleFrom = couple ? startingPrice(couple) : null;
  const soloFrom = solo ? startingPrice(solo) : null;
  const coupleSizes = (couple?.sizes ?? []).filter((s) => s.priceInr);
  const sizes = coupleSizes.map((s) => withInches(s.label)).join(", ");
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  // Same maths as the gift guides' order-by dates: slowest delivery plus the days to approve the design.
  const own = ownDatePlan(window);
  const orderBy = own?.daysAhead ?? 12;
  const couplePrice = coupleFrom ? ` Couple toppers start at ${formatInr(coupleFrom)}.` : "";

  return (
    <StyleLanding
      slug="cake-topper"
      crumb="Cake topper"
      pageLd={guidePageLd({ name: CAKE_TOPPER_TITLE, description: cakeTopperDescription(products, city), path: "/cake-topper", products, about: ["couple-figurine", "solo-figurine"], dateModified: pageUpdatedAt("/cake-topper") })}
      h1="A wedding or engagement cake topper that actually looks like you"
      summaryTestId="cake-summary"
      summary={`${settings.brandName} makes custom cake toppers from your photo, for weddings, engagements and anniversaries. The couple is 3D printed in multiple colours, in your own outfits, in ${city}.${coupleFrom ? ` Couple toppers start at ${formatInr(coupleFrom)}` : ""}${coupleFrom && soloFrom ? ` and single figures at ${formatInr(soloFrom)}.` : coupleFrom ? "." : ""}${sizes ? ` Sizes: ${sizes}.` : ""} Delivery across India is free. You see a free design preview and approve it before we print. ${deliveryLine(window)}`}
      primary={{ href: "/studio?product=couple-figurine", label: "Design our cake topper" }}
      secondary={{ href: "/studio?product=solo-figurine", label: "Single-person topper" }}
      stickyBar={{
        previewHref: "/studio?product=couple-figurine",
        whatsapp: settings.whatsapp,
        waText: "Hi! I'd like a custom cake topper from our photo.",
      }}
      noteFirst
      note={{
        title: "Is it safe on the cake?",
        text: "The topper isn't food. Stand it on a small cake board or a clean disc on top of the cake, and lift it off before cutting. After the party it goes on a shelf at home.",
      }}
      steps={[
        { title: "Upload your photo", text: "A clear photo of the two of you, or two separate photos. Wedding, engagement or everyday outfits all work." },
        { title: "Say it's a cake topper", text: "Tell the design chat the occasion and the look you want: outfits, pose, names or the date for the base." },
        { title: "See a free preview", text: "Ask for changes until it looks right. Nothing is charged for previews." },
        { title: "Order before the date", text: `Order at least ${orderBy} days before the event so it arrives in time.` },
        { title: "Printed and delivered", text: `Printed in multiple colours in ${city}, photographed for you, and delivered to your home or the venue anywhere in India.` },
      ]}
      ideas={[
        { title: "Sherwani and lehenga", text: "The bride and groom in their wedding outfits. Fine embroidery becomes solid colours with a plain border, which is what prints cleanly." },
        { title: "Saree and suit", text: "Your reception look, or a silk saree with a gold border and a suit or kurta." },
        { title: "Varmala pose", text: "Send the varmala photo and we keep the pose, or ask for holding hands or side by side." },
        { title: "Names and date on the base", text: "The free black base carries your names and the date in white, with an emoji in colour if you like." },
        { title: "Parents' anniversary", text: "Their wedding photo recreated for the anniversary cake, with the date on the base." },
        { title: "Birthday cake", text: "A single-person topper of the birthday star, holding something they love." },
      ]}
      includes={[
        "A design made from your photo, with a free preview and changes until you're happy",
        "Multi-colour 3D print in coloured PLA+ filament, with no paint",
        "A free black base with your names or the date",
        "Photos of the finished topper before it ships",
        "Free delivery to any address in India",
      ]}
      productLinks={[
        ...(couple ? [{ href: "/products/couple-figurine", label: "Couple sizes and prices" }] : []),
        ...(solo ? [{ href: "/products/solo-figurine", label: "Single-person sizes and prices" }] : []),
      ]}
      faqs={[
        {
          question: "Can you make a wedding cake topper that looks like us?",
          answer: "Yes. Upload a photo of the two of you in the design studio and say it's a cake topper. You'll see a free preview in your outfits and pose, and you can ask for changes before you order.",
        },
        {
          question: "Can you make an engagement cake topper from our photo?",
          answer: `Yes. Send a photo of the two of you and say it's for your engagement. We design the couple in your engagement outfits, with your names and the date on the base.${couplePrice}`,
        },
        {
          question: "How much does a custom cake topper cost?",
          answer: `${coupleFrom ? `A couple topper starts at ${formatInr(coupleFrom)}` : "Couple toppers are priced by size"}${soloFrom ? ` and a single-person topper at ${formatInr(soloFrom)}` : ""}. The design preview, the name base and delivery across India are free.`,
        },
        {
          question: "What sizes are there?",
          answer: sizes
            ? `${sizes}. Tell us the size of your cake in the chat and we'll suggest one.`
            : "Several sizes; tell us the size of your cake and we'll suggest one.",
        },
        {
          question: "How early should we order?",
          answer: `${deliveryLine(window)} To be safe, order at least ${orderBy} days before the wedding or party; add the date at checkout and we'll confirm.`,
        },
        {
          question: "Can it go directly on the cake?",
          answer: "Not straight into the icing. Stand it on a small cake board or a clean disc and lift it off before cutting. It's printed in PLA+, so it isn't edible.",
        },
        { question: "Can you deliver to the wedding venue?", answer: "Yes, to any address in India. Delivery is free." },
      ]}
      related={[
        { href: "/gifts/wedding", label: "Wedding gift ideas" },
        { href: "/gifts/engagement", label: "Engagement gifts" },
        { href: "/gifts/anniversary", label: "Anniversary gifts" },
        { href: "/gifts/for-couples", label: "Gifts for couples" },
        { href: "/custom-anime-figurine", label: "Anime-style figurine" },
        { href: "/3d-miniature-price-in-india", label: "Prices in India" },
      ]}
    >
      <AnswerSection id="engagement" title="Engagement cake topper">
        An engagement cake topper is the two of you as a small 3D printed figure, made from your photo. Send an engagement or pre-wedding photo and say what you&apos;ll wear on the day. We keep the pose from your photo, or you can ask for a ring-exchange pose. Your names and the engagement date go on the free black base.{couplePrice} You see a free preview and approve it before we print.
      </AnswerSection>

      <AnswerSection id="wedding" title="Wedding cake topper" link={{ href: "/gifts/wedding", label: "More wedding gift ideas" }}>
        A wedding cake topper shows the bride and groom in their wedding outfits: sherwani and lehenga, saree and suit, or the reception look. A varmala photo works when both faces are clearly visible. Fine embroidery and thin jewellery are simplified into solid colours and a plain border, so the print stays clean. The names and the wedding date go on the base.{couplePrice}
      </AnswerSection>

      <AnswerSection id="anniversary" title="Anniversary cake topper" link={{ href: "/gifts/anniversary", label: "More anniversary gift ideas" }}>
        For an anniversary cake, we recreate the couple from their wedding photo or a favourite recent one. An old printed photo is fine if you photograph it on a phone and both faces are clear. Add the names and the date to the base. After the party the topper goes on a shelf at home.
      </AnswerSection>

      {coupleSizes.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">Cake topper sizes and prices</h2>
          <p className="mt-3 text-[15px] text-muted-foreground">Prices are for a couple topper, with the name base and delivery across India included.</p>
          <div className="mt-4">
            <FactsTable
              testId="cake-prices"
              caption="Couple cake topper sizes and prices"
              head={["Size", "Couple topper"]}
              rows={coupleSizes.map((s) => [withInches(s.label), formatInr(s.priceInr!)])}
            />
          </div>
        </section>
      )}

      <section className="rounded-3xl border border-border bg-surface p-6" data-testid="cake-need-by">
        <h2 className="text-xl font-semibold">Need it by a date?</h2>
        <p className="mt-2 text-[15px]">
          {own ? (
            <>
              <span className="font-semibold">Order at least {own.daysAhead} days before your event.</span> An order placed today is safe for an event on or after{" "}
              <span className="font-semibold">{formatDay(own.safeFrom)}</span>.
            </>
          ) : (
            <span className="font-semibold">Each topper is made to order, so order as early as you can.</span>
          )}
        </p>
        <p className="mt-2 text-[15px] text-muted-foreground">
          {window ? `${deliveryLine(window)} We add a couple of days for you to approve the design. ` : ""}
          Add your date at checkout under “Need it by a date?” and we confirm on WhatsApp. If your date is closer than that, message us before you order and
          we&apos;ll tell you honestly whether it can arrive in time.
        </p>
        {settings.whatsapp && (
          <a
            href={waLink(settings.whatsapp, "Hi! I'd like a custom cake topper. My event date is: ")}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonClass("whatsapp", "md")} mt-4`}
          >
            <MessageCircle /> Ask about my date on WhatsApp
          </a>
        )}
      </section>
    </StyleLanding>
  );
}
