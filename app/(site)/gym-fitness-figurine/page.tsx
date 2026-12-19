import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Showcase } from "@/components/site/showcase";
import { ShortAnswer } from "@/components/site/short-answer";
import { AnswerSection, FactsTable, StyleLanding } from "@/components/site/style-landing";
import { gymAnswer } from "@/lib/answer-blocks";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { figurineSizeRows, gymBulkText, gymContent } from "@/lib/fitness-travel";
import { GYM_PATH, GYM_TITLE, gymDescription } from "@/lib/landing-meta";
import { pageUpdatedAt } from "@/lib/page-dates";
import { pageShareMeta } from "@/lib/seo";
import { fullShowcaseSets } from "@/lib/showcase";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { guidePageLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { formatInr, withInches } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Yours3D-only landing page for a gym and fitness mini-me (New Year plan, part A,
 * owner approved 8 Dec 2026). Prices come from the live catalog (solo and couple
 * figurines) and the owner's price list (corporate price for gyms and trainers).
 * Sparky3D Craft Co gets a 404 here, and its proxy redirects the path (lib/theme.ts).
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return {};
  const [settings, products] = await Promise.all([getSettings().catch(() => DEFAULT_SETTINGS), listProducts().catch(() => [])]);
  const description = gymDescription(products, settings.city || "Bengaluru", arrivalWindow(settings));
  return {
    title: GYM_TITLE,
    description,
    alternates: { canonical: GYM_PATH },
    ...pageShareMeta({ title: GYM_TITLE, description, url: GYM_PATH, siteName: settings.brandName }),
  };
}

export default async function GymFitnessFigurine() {
  if (isSparky()) notFound();
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  const facts = { brand: settings.brandName, city, products, priceList: settings.priceList, window };
  const c = gymContent(facts);
  const rows = figurineSizeRows(products);
  // Real prints only: there is no real gym print photo yet, so this shows the real solo set (photo → design → print).
  // TODO(owner): when the first real gym / fitness mini-me is printed, add its photo, design and print to
  // lib/showcase.ts (public/showcase/) and show that set here instead. Never an AI picture.
  const proof = fullShowcaseSets().filter((s) => s.productId === "solo-figurine").slice(0, 1);

  return (
    <StyleLanding
      slug={GYM_PATH.slice(1)}
      crumb="Gym & fitness mini-me"
      pageLd={guidePageLd({
        name: GYM_TITLE,
        description: gymDescription(products, city, window),
        path: GYM_PATH,
        products,
        about: ["solo-figurine", "couple-figurine"],
        dateModified: pageUpdatedAt(GYM_PATH),
      })}
      h1="Gym and fitness mini-me: a 3D figurine of you in your workout gear, from your photo"
      summaryTestId="gym-summary"
      summary={c.summary}
      primary={{ href: "/studio", label: "Design my gym mini-me" }}
      secondary={{ href: "/gifts/new-year", label: "New Year gift ideas" }}
      stickyBar={{
        previewHref: "/studio",
        whatsapp: settings.whatsapp,
        waText: "Hi! I'd like a gym mini-me figurine from my photo.",
      }}
      note={c.note}
      steps={c.steps}
      ideasTitle="Gym and fitness mini-me ideas"
      ideas={c.ideas}
      includes={c.includes}
      productLinks={[
        { id: "solo-figurine", label: "Solo figurine: sizes & live prices" },
        { id: "couple-figurine", label: "Couple figurine for gym partners" },
      ]
        // Only products the shop lists, so no link leads to a missing page.
        .filter((l) => products.some((p) => p.id === l.id))
        .map((l) => ({ href: `/products/${l.id}`, label: l.label }))}
      faqs={c.faqs}
      related={[
        { href: "/gifts/new-year", label: "New Year gifts" },
        { href: "/travel-figurine", label: "Travel & honeymoon figurine" },
        { href: "/gifts/for-boyfriend", label: "Gifts for boyfriend" },
        { href: "/gifts/for-husband", label: "Gifts for husband" },
        { href: "/custom-bobblehead", label: "Custom bobblehead" },
        { href: "/corporate-gifts", label: "Corporate & bulk gifts" },
      ]}
    >
      <ShortAnswer answer={gymAnswer({ brand: settings.brandName, city, products, window })} />

      {rows.length > 0 && (
        <section>
          <h2 className="text-2xl font-semibold">Gym mini-me sizes and prices</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            One person in gym gear is a solo figurine; two gym partners on one base are a couple figurine. Props, pose and base text are free, and delivery anywhere in India is included.
          </p>
          <div className="mt-4">
            <FactsTable
              testId="gym-prices"
              caption="Gym mini-me figurine sizes and prices"
              head={["Size", "One person", "Two gym partners"]}
              rows={rows.map((r) => [withInches(r.label), r.solo ? formatInr(r.solo) : "—", r.couple ? formatInr(r.couple) : "—"])}
            />
          </div>
        </section>
      )}

      <AnswerSection id="bulk" title="Bulk orders for gyms and trainers" link={{ href: "/corporate-gifts", label: "Corporate and bulk gifts: quote form" }}>
        <span data-testid="gym-bulk">{gymBulkText(facts)}</span>
      </AnswerSection>

      {proof.length > 0 && (
        <div data-testid="gym-showcase">
          <Showcase sets={proof} heading="A real solo mini-me: the photo, the design, the finished print" />
        </div>
      )}
    </StyleLanding>
  );
}
