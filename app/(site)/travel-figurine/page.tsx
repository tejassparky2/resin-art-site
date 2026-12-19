import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Showcase } from "@/components/site/showcase";
import { ShortAnswer } from "@/components/site/short-answer";
import { AnswerSection, FactsTable, StyleLanding } from "@/components/site/style-landing";
import { travelAnswer } from "@/lib/answer-blocks";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { figurineSizeRows, travelContent } from "@/lib/fitness-travel";
import { keychainFacts, TRAVEL_PATH, TRAVEL_TITLE, travelDescription } from "@/lib/landing-meta";
import { pageUpdatedAt } from "@/lib/page-dates";
import { pageShareMeta } from "@/lib/seo";
import { fullShowcaseSets } from "@/lib/showcase";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { guidePageLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { formatInr, withInches } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Yours3D-only landing page for a travel, holiday or honeymoon figurine (New Year
 * plan, part A, owner approved 8 Dec 2026). Prices come from the live catalog
 * (solo, couple and family figurines, keychains). Sparky3D Craft Co gets a 404
 * here, and its proxy redirects the path (lib/theme.ts).
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return {};
  const [settings, products] = await Promise.all([getSettings().catch(() => DEFAULT_SETTINGS), listProducts().catch(() => [])]);
  const description = travelDescription(products, settings.city || "Bengaluru", arrivalWindow(settings));
  return {
    title: TRAVEL_TITLE,
    description,
    alternates: { canonical: TRAVEL_PATH },
    ...pageShareMeta({ title: TRAVEL_TITLE, description, url: TRAVEL_PATH, siteName: settings.brandName }),
  };
}

export default async function TravelFigurine() {
  if (isSparky()) notFound();
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  const c = travelContent({ brand: settings.brandName, city, products, priceList: settings.priceList, window });
  const rows = figurineSizeRows(products);
  const keychain = keychainFacts(products, settings.priceList).flatEach;
  // Real prints only: the real couple set below was made from a beach photo. There is no real travel print photo yet.
  // TODO(owner): when the first real travel / honeymoon figurine is printed, add its photo, design and print to
  // lib/showcase.ts (public/showcase/) and show that set here. Never an AI picture.
  const proof = fullShowcaseSets().filter((s) => s.productId === "couple-figurine").slice(0, 1);

  return (
    <StyleLanding
      slug={TRAVEL_PATH.slice(1)}
      crumb="Travel & honeymoon figurine"
      pageLd={guidePageLd({
        name: TRAVEL_TITLE,
        description: travelDescription(products, city, window),
        path: TRAVEL_PATH,
        products,
        about: ["couple-figurine", "solo-figurine", "family-figurine"],
        dateModified: pageUpdatedAt(TRAVEL_PATH),
      })}
      h1="Travel and honeymoon figurine: your trip photo as a 3D miniature"
      summaryTestId="travel-summary"
      summary={c.summary}
      primary={{ href: "/studio?product=couple-figurine", label: "Design from our trip photo" }}
      secondary={{ href: "/gifts/valentines", label: "Valentine's gift ideas" }}
      stickyBar={{
        previewHref: "/studio?product=couple-figurine",
        whatsapp: settings.whatsapp,
        waText: "Hi! I'd like a 3D figurine made from our trip photo.",
      }}
      note={c.note}
      steps={c.steps}
      ideasTitle="Travel and holiday figurine ideas"
      ideas={c.ideas}
      includes={c.includes}
      productLinks={[
        { id: "couple-figurine", label: "Couple figurine: sizes & live prices" },
        { id: "solo-figurine", label: "Solo figurine" },
        { id: "family-figurine", label: "Family figurine" },
        { id: "custom-keychains", label: "Name & photo keychains" },
      ]
        // Only products the shop lists, so no link leads to a missing page.
        .filter((l) => products.some((p) => p.id === l.id))
        .map((l) => ({ href: `/products/${l.id}`, label: l.label }))}
      faqs={c.faqs}
      related={[
        { href: "/gifts/valentines", label: "Valentine's Day gifts" },
        { href: "/gifts/new-year", label: "New Year gifts" },
        { href: "/gifts/anniversary", label: "Anniversary gifts" },
        { href: "/gifts/for-couples", label: "Gifts for couples" },
        { href: "/gifts/family", label: "Family gifts" },
        { href: "/gym-fitness-figurine", label: "Gym & fitness mini-me" },
      ]}
    >
      <ShortAnswer answer={travelAnswer({ brand: settings.brandName, city, products, window })} />

      {rows.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">Travel figurine sizes and prices</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            A solo traveller is a solo figurine and the two of you are a couple figurine. The suitcase, backpack, pose and base text are free, and delivery anywhere in India is included.
          </p>
          <div className="mt-4">
            <FactsTable
              testId="travel-prices"
              caption="Travel and honeymoon figurine sizes and prices"
              head={["Size", "One person", "Couple"]}
              rows={rows.map((r) => [withInches(r.label), r.solo ? formatInr(r.solo) : "—", r.couple ? formatInr(r.couple) : "—"])}
            />
          </div>
        </section>
      )}

      <AnswerSection
        id="luggage-tag"
        title="A matching name keychain as a luggage tag"
        link={products.some((p) => p.id === "custom-keychains") ? { href: "/products/custom-keychains", label: "Custom name & photo keychains" } : undefined}
      >
        <span data-testid="travel-luggage-tag">
          A custom name or photo keychain hangs on a suitcase or backpack as a luggage tag{keychain ? `; a 2.5D keychain is ${formatInr(keychain)}` : ""}. Order it with the figurine, with the same names, and it is delivered free anywhere in India.
        </span>
      </AnswerSection>

      {proof.length > 0 && (
        <div data-testid="travel-showcase">
          <Showcase sets={proof} heading="A real couple miniature from a beach photo: the photo, the design, the finished print" />
        </div>
      )}
    </StyleLanding>
  );
}
