import type { Metadata } from "next";
import { PageVideos } from "@/components/site/site-video";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Sparkles } from "lucide-react";
import { BulkCartButton } from "@/components/site/bulk-cart-button";
import { BulkEnquirySection, BulkPriceSection, HeroOutlineLink, WhatsAppLink } from "@/components/site/bulk-page-parts";
import { AnswerSection, StyleLanding } from "@/components/site/style-landing";
import { PIGGY_BANK_ID, RETURN_GIFTS_PATH, returnGiftsContent } from "@/lib/bulk-pages";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { KEYCHAIN_ID } from "@/lib/landing-meta";
import { pageShareMeta } from "@/lib/seo";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { isSparky } from "@/lib/theme";
import { formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Return gifts (plan of 3 Dec 2026, page 2). Yours3D only: on Sparky3D Craft
 * Co the path redirects to /corporate-gifts (lib/theme.ts SPARKY_REMOVED).
 * Words and prices come from lib/bulk-pages.ts (live catalog). Nothing about
 * kids' safety, logos or the 50+ price: the owner hasn't confirmed them.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const c = returnGiftsContent(products, { brandName: settings.brandName, city: settings.city || "Bengaluru", window: arrivalWindow(settings) });
  return {
    title: c.title,
    description: c.description,
    alternates: { canonical: RETURN_GIFTS_PATH },
    ...pageShareMeta({ title: c.title, description: c.description, url: RETURN_GIFTS_PATH, siteName: settings.brandName }),
  };
}

const KINDS = ["Photo keychains (return gifts)", "Name piggy banks", "Couple figurines for family", "Religious models", "Something else"];

export default async function ReturnGifts() {
  if (isSparky()) notFound();
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const city = settings.city || "Bengaluru";
  const c = returnGiftsContent(products, { brandName: settings.brandName, city, window: arrivalWindow(settings) });
  const keychain = products.find((p) => p.id === KEYCHAIN_ID);
  const keySize = keychain?.sizes.find((z) => z.priceInr);
  const k = c.keychain;
  const whatsapp = settings.whatsapp || undefined;
  const cartLabel = `Add ${c.cartQty} keychains to cart${k.bulkEach && c.cartQty >= (k.bulkMinQty ?? Infinity) ? ` · ${formatInr(k.bulkEach)} each` : ""}`;
  const section = (id: string) => c.sections.find((x) => x.id === id)!;
  const piggySection = c.sections.find((x) => x.id === "piggy-bank");

  return (
    <StyleLanding
      slug={RETURN_GIFTS_PATH.slice(1)}
      crumb="Return gifts"
      h1="3D printed return gifts with your photo on every one"
      summary={c.summary}
      summaryTestId="return-gifts-summary"
      primary={{ href: "/products/custom-keychains", label: "Photo keychains" }}
      stickyBar={{
        previewHref: "/studio?product=custom-keychains",
        whatsapp: settings.whatsapp,
        waText: "Hi! I'd like photo keychains as return gifts. Number of guests: ",
      }}
      actions={
        <>
          {keychain && keySize ? (
            <BulkCartButton
              productId={keychain.id}
              productName={keychain.name}
              sizeId={keySize.id}
              sizeLabel={keySize.label}
              qty={c.cartQty}
              unitPrice={k.bulkEach ?? keySize.priceInr!}
              label={cartLabel}
              className="h-auto min-h-12 bg-gold py-2.5 text-primary whitespace-normal hover:bg-gold-light"
            />
          ) : (
            <HeroOutlineLink href="/studio?product=custom-keychains">
              <Sparkles /> Design a photo keychain
            </HeroOutlineLink>
          )}
          {whatsapp && (
            <WhatsAppLink onDark whatsapp={whatsapp} text="Hi! I'd like photo keychains as return gifts. Number of guests: " label="Send your guest list" testId="return-gifts-whatsapp" />
          )}
          <HeroOutlineLink href="#enquiry">Bulk enquiry form</HeroOutlineLink>
        </>
      }
      ideasTitle="Return gifts for every function"
      ideas={c.occasions}
      steps={[
        { title: "Send the photo", text: "One photo for every keychain, or a list of names and photos on WhatsApp." },
        { title: "See the design", text: "We show you the design before anything is printed. Changes are free until you approve." },
        { title: "Approve and pay", text: "Printing starts once you approve the design and pay in full." },
        { title: "Delivered", text: `Printed in multiple colours in ${city} and delivered free to any address in India.` },
      ]}
      includes={[
        "A design from your photo, shown to you before printing",
        "Printed in multi-colour PLA+, with the colours in the filament (no paint)",
        "Your photo, character or name on a black background",
        "Free delivery to any address in India",
      ]}
      productLinks={[
        ...(keychain ? [{ href: "/products/custom-keychains", label: "Keychain sizes, kinds and prices" }] : []),
        ...(piggySection ? [{ href: `/products/${PIGGY_BANK_ID}`, label: "Name piggy bank" }] : []),
        ...(products.some((p) => p.id === "religious-models") ? [{ href: "/products/religious-models", label: "Religious models" }] : []),
      ]}
      faqs={c.faqs}
      related={[
        { href: "/products/custom-keychains", label: "Custom photo keychains" },
        { href: "/gifts/birthday", label: "Birthday gifts" },
        { href: "/gifts/wedding", label: "Wedding gifts" },
        { href: "/cake-topper", label: "Cake topper" },
        { href: "/bulk-3d-miniatures", label: "Bulk 3D miniatures" },
        { href: "/corporate-gifts", label: "Corporate gifts" },
      ]}
    >
      <PageVideos path={RETURN_GIFTS_PATH} />

      <BulkPriceSection
        title="What return gifts cost"
        intro="Prices from our catalog. The bulk price applies by itself in the cart. Delivery across India is free."
        caption="Return gift prices"
        rows={c.priceRows}
      />

      <AnswerSection id="one-design" title={section("one-design").title}>
        {section("one-design").text}
      </AnswerSection>

      <AnswerSection id="each-guest" title={section("each-guest").title}>
        {section("each-guest").text}
      </AnswerSection>

      {piggySection && (
        <AnswerSection id="piggy-bank" title={piggySection.title} link={{ href: `/products/${PIGGY_BANK_ID}`, label: "See the name piggy bank" }}>
          {piggySection.text}
        </AnswerSection>
      )}

      <AnswerSection id="housewarming" title={section("housewarming").title} link={products.some((p) => p.id === "religious-models") ? { href: "/products/religious-models", label: "See the religious models" } : undefined}>
        {section("housewarming").text}
      </AnswerSection>

      <section id="wedding" className="scroll-mt-20">
        <h2 className="text-2xl font-semibold">Wedding and engagement guests</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          The couple&apos;s photo on a keychain is a small thank-you for the guests. For the couple themselves, see the{" "}
          <Link href="/cake-topper" className="font-semibold text-accent underline underline-offset-4">cake topper</Link> and{" "}
          <Link href="/gifts/wedding" className="font-semibold text-accent underline underline-offset-4">wedding gift ideas</Link>.
        </p>
      </section>

      <section className="rounded-3xl border border-border bg-surface p-6" data-testid="return-gifts-budget">
        <h2 className="text-xl font-semibold">{section("budget").title}</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">{section("budget").text}</p>
      </section>

      <BulkEnquirySection
        title="Send us your list"
        intro="Tell us the function, how many guests and the date. A rough number is fine. We reply on WhatsApp."
        kinds={KINDS}
        page={RETURN_GIFTS_PATH}
        whatsapp={whatsapp}
      />
    </StyleLanding>
  );
}
