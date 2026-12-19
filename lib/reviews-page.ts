import { fitSentences } from "@/lib/meta-text";

/**
 * Words for /reviews (plan B7, Dec 2026). The count and the average are read
 * live from the reviews table and passed in; nothing here states a number of
 * its own. With no approved reviews the page says so plainly.
 */
export type ReviewTotals = { count: number; average: number };

/** "Yours 3D India Reviews: Real Customers, Real Prints" (the brand comes from settings). */
export function reviewsTitle(brandName: string): string {
  return `${brandName} Reviews: Real Customers, Real Prints`;
}

/** The line under the H1. */
export function reviewsSummary(totals: ReviewTotals, brandName: string): string {
  if (totals.count <= 0) {
    return `No customer reviews are published here yet. A review appears on this page only after a real customer of ${brandName} writes one and we approve it. We don't write, buy or copy reviews.`;
  }
  const n = totals.count === 1 ? "1 review" : `${totals.count} reviews`;
  return `${n} from real customers of ${brandName}, with an average of ${totals.average.toFixed(1)} out of 5. Each one is a customer's own words: written on this site, or sent to us and added with their OK. We don't write, buy or copy reviews.`;
}

/** Meta description: the live count when there is one, never a made-up figure. */
export function reviewsDescription(totals: ReviewTotals, brandName: string, city: string): string {
  return fitSentences([
    totals.count > 0
      ? `Read ${totals.count === 1 ? "1 real customer review" : `${totals.count} real customer reviews`} of ${brandName}, average ${totals.average.toFixed(1)} out of 5.`
      : `Customer reviews of ${brandName}, and plain answers about who we are.`,
    `Custom 3D printed miniatures made in ${city}.`,
    "How the free preview, approval and payment work.",
  ]);
}

/**
 * Lines of a published policy that mention a topic, word for word (markdown
 * bullets and bold marks removed). Used for "what if it arrives damaged?":
 * the page repeats only what the refund policy itself says, and says nothing
 * when the policy doesn't cover it. Headings and unfinished [[placeholders]]
 * are skipped.
 */
export function policyLinesAbout(body: string | null | undefined, topic: RegExp): string[] {
  return (body ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !/\[\[[^\]]*\]\]/.test(l))
    .map((l) => l.replace(/^([-*+]|\d+[.)])\s+/, "").replace(/\*\*|__/g, "").trim())
    .filter((l) => topic.test(l));
}

/** Damage, breakage or the wrong item on arrival. */
export const DAMAGE_TOPIC = /damag|broken|break|defect|wrong (item|piece|product)/i;
