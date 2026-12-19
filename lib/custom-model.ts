import { totalDaysLine } from "@/lib/delivery-india";

/**
 * Yours3D /products/custom-model: 3D models of buildings (all-India lift, 14 Dec 2026).
 *
 * Search Console had "3d miniature model" and "3d couple miniature"-type searches
 * landing on this page at position ~50, and customers ask for building models
 * (a stately home with columns, arches and statues, 13 Dec 2026). Owner, 14 Dec
 * 2026: "you can mention buildings yes we need to reach all India".
 *
 * Facts only: building, house, temple/mandir and architectural models are in
 * lib/print-catalog.ts ("we can print anything 3D printable", owner 7 Dec); every
 * custom model is quoted (no "from" price, owner 1 Dec); the studio shows a design
 * preview and changes before approval; multi-colour PLA+, no paint; free delivery
 * across India. No finished-building claims and no example prices.
 */
type Window = { minDays: number; maxDays: number } | null;
export type CustomModelFacts = { brand: string; city: string; window: Window };

export const CUSTOM_MODEL_ID = "custom-model";

export const BUILDING_KINDS = ["your house or family home", "a temple or mandir", "a heritage building or landmark", "a school, college or office building", "a wedding or event venue"];

export function buildingSection(f: CustomModelFacts): { title: string; paragraphs: string[]; kinds: string[] } {
  return {
    title: "3D models of buildings, houses and landmarks",
    paragraphs: [
      `${f.brand} 3D prints scale models of buildings from photos and delivers them anywhere in India: a house you grew up in, a new home, a temple, a college or a landmark, as a gift, a housewarming memento or a showpiece.`,
      "Send photos of the front and the sides, and a view from above if you have one. The design chat shows you a preview first, and you can ask for changes, such as the number of windows, columns or arches, or a lawn on the base, before you approve it.",
      `Every building is quoted for its size and detail. It is 3D printed in multi-colour PLA+ in ${f.city}, so the colour is in the material and nothing is painted, and delivered free to any address in India. Small details such as window frames are simplified at small sizes, so a wider model shows more of the building.`,
    ],
    kinds: BUILDING_KINDS,
  };
}

export function customModelFaqs(f: CustomModelFacts): { question: string; answer: string }[] {
  const days = totalDaysLine(f.window);
  return [
    {
      question: "Can you make a 3D model of my house or a building from photos?",
      answer: "Yes. Send photos of the front and the sides, and one from above if you have it. You see a design preview first, ask for any changes, and we print only after you approve it.",
    },
    {
      question: "How much does a 3D model of a building cost?",
      answer: "Every building is quoted for its size and the amount of detail. Ask in the design chat or on WhatsApp with your photos and the width you want, and we reply with the price. Delivery anywhere in India is free.",
    },
    {
      question: "Can you make a temple or mandir model?",
      answer: "Yes. Temple and mandir models are made the same way: from your photos, with a preview to approve before printing.",
    },
    {
      question: "What size should a building model be?",
      answer: "Tell us the width you have in mind. Fine details such as window frames are simplified at small sizes, so we suggest a size where the details you care about stay clear.",
    },
    {
      question: "Is the building model painted?",
      answer: "No. It is 3D printed in multi-colour PLA+ filament, so the colour is in the material itself.",
    },
    {
      question: "Do you deliver building models across India?",
      answer: days ? `Yes, free to any address in India: ${days} for most pieces. A large or very detailed model can take longer, and we tell you the time with the quote.` : "Yes, free to any address in India. We tell you the time with the quote.",
    },
  ];
}
