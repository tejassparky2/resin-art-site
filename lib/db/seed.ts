import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { DEFAULT_SETTINGS } from "@/lib/site-types";

/**
 * First-run content so a fresh install is usable. Products and prices are
 * SAMPLES: the admin dashboard shows a "review your catalog" notice until the
 * owner confirms them in /admin/products. FAQs only describe how the studio
 * itself works — no business promises (shipping, refunds...) are invented.
 */
const SAMPLE_SIZES = (a: number, b: number, c: number) => [
  { id: "13cm", label: "Small · 13 cm", priceInr: a },
  { id: "15cm", label: "Standard · 15 cm", priceInr: b },
  { id: "18cm", label: "Large · 18 cm", priceInr: c },
  { id: "20cm", label: "XL · 20 cm", priceInr: c + 1000 },
];

export const SAMPLE_PRODUCTS: (typeof schema.products.$inferInsert)[] = [
  {
    id: "solo-figurine",
    name: "Solo figurine",
    tagline: "One person, full of personality",
    description:
      "A custom 3D printed figurine of one person, designed from your photo and printed in multiple colours.\n\nTheir face, hairstyle, favourite outfit and a pose that's so them, turned into a cute mini-me standing on a black base with their name.\n\nGreat for birthdays, graduations, promotions, farewells, work anniversaries, desk décor and corporate gifting.",
    sizes: SAMPLE_SIZES(3999, 4999, 5999),
    aiNotes: "Exactly one person.",
    sortOrder: 1,
  },
  {
    id: "couple-figurine",
    name: "Couple figurine",
    tagline: "Two people, one story",
    description:
      "A custom 3D printed figurine of two people, designed from your photos and printed in multiple colours.\n\nKeep your signature pose from a favourite photo, or choose a new one: holding hands, a hug, your wedding-day look. Also used for one person with their bike or car.\n\nGreat for anniversaries, weddings, engagements, Valentine's Day and gifts for parents.",
    sizes: SAMPLE_SIZES(5999, 6999, 7999),
    aiNotes: "Two people, OR one person together with their vehicle (bike, car, scooter).",
    sortOrder: 2,
  },
  {
    id: "pet-figurine",
    name: "Person + pet",
    tagline: "Because they're family too",
    description: "One person with their dog, cat or any furry (or scaly) best friend.",
    sizes: SAMPLE_SIZES(5499, 6499, 7499),
    aiNotes: "One person plus one pet.",
    sortOrder: 3,
  },
  {
    id: "family-figurine",
    name: "Family figurine",
    tagline: "The whole crew, 3–4 people",
    description: "A keepsake of the whole family, designed from one group photo.",
    sizes: SAMPLE_SIZES(8999, 9999, 10999),
    aiNotes: "Three or four people (pets can be included).",
    sortOrder: 4,
  },
  {
    id: "custom-model",
    name: "Custom 3D model",
    tagline: "Mascots, trophies, props — anything",
    description:
      "Your idea, 3D printed: mascots, trophies, props and one-of-a-kind pieces, from a sketch, a photo, an AI-generated design or just a description.\n\nWe turn it into a printable 3D model and quote you a price on WhatsApp, then print it once you approve.\n\nGreat for brands and startups, events and college fests, awards, cosplay and unique gifts.",
    sizes: [
      { id: "small", label: "Small", priceInr: null },
      { id: "medium", label: "Medium", priceInr: null },
      { id: "large", label: "Large", priceInr: null },
    ],
    aiNotes:
      "Anything that is not a figurine of people/pets: mascots, logos-as-objects, trophies, props, characters, keychains. Price is quoted by the team.",
    sortOrder: 5,
  },
];

const STUDIO_FAQS = [
  {
    id: "faq-how",
    question: "How does the design studio work?",
    answer:
      "Upload a photo (or a design you already have), and our AI studio creates figurine previews in a couple of minutes. Pick your favourite, ask for tweaks, then choose a size and place your order.",
    sortOrder: 1,
  },
  {
    id: "faq-photo",
    question: "What kind of photo works best?",
    answer:
      "A clear, well-lit photo where faces are visible from the front works best. Avoid sunglasses, heavy filters and very dark or blurry shots. Extra angles help us capture the likeness.",
    sortOrder: 2,
  },
  {
    id: "faq-preview",
    question: "Will the print look exactly like the preview?",
    answer:
      "The preview is a concept of your figurine. When we prepare it for 3D printing, very fine details and busy patterns are simplified and poses can be adjusted slightly for stability — we always keep the likeness and overall feel as close as possible.",
    sortOrder: 3,
  },
];

export async function seedIfEmpty(db: PostgresJsDatabase<typeof schema>) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.settings);
  if (Number(n) > 0) return;

  // Settings row doubles as the "already seeded" marker, so an owner who
  // deletes every product doesn't get samples back on restart.
  await db
    .insert(schema.settings)
    .values({ key: "site", value: DEFAULT_SETTINGS })
    .onConflictDoNothing();
  await db.insert(schema.products).values(SAMPLE_PRODUCTS).onConflictDoNothing();
  await db.insert(schema.faqs).values(STUDIO_FAQS).onConflictDoNothing();
}
