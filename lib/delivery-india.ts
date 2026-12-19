/**
 * Yours3D: "Delivery across India" (compete plan, 7 Dec 2026). People ask an AI
 * assistant "I live in Mumbai, who delivers here?", and no page of ours named a
 * city other than Bengaluru.
 *
 * Owner's facts only (1 Nov 2026): free delivery to any address in India, 7–10
 * days in total from order (read from the delivery settings), often sooner,
 * Bengaluru usually 5–6 days. There are NO per-city day numbers: we don't have
 * them, so none are written. One section on existing pages, never a page per
 * city (no doorway pages). Not shown on the Sparky3D Craft Co site.
 */
export const DELIVERY_CITIES = ["Mumbai", "Delhi NCR", "Hyderabad", "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Lucknow", "Kochi", "Chandigarh"] as const;

type Window = { minDays: number; maxDays: number } | null;
export type DeliveryIndiaFacts = { brand: string; city: string; window: Window };

const list = (parts: readonly string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

const isBengaluru = (city: string) => /bengaluru|bangalore/i.test(city);

/** "7–10 days in total from order, often sooner", from the delivery settings; null when they aren't set. */
export function totalDaysLine(window: Window): string | null {
  return window ? `${window.minDays}–${window.maxDays} days in total from order, often sooner` : null;
}

/** The owner's own city figure, only while the pieces are made in Bengaluru. */
export function homeCityLine(city: string): string | null {
  return isBengaluru(city) ? "Orders within Bengaluru usually arrive in 5–6 days." : null;
}

export const DELIVERY_INDIA_TITLE = "Delivery across India";

/** The section's paragraph: every city named, one honest time for all of them. */
export function deliveryIndiaText(f: DeliveryIndiaFacts): string {
  const days = totalDaysLine(f.window);
  return [
    `${f.brand} delivers free to any address in India: ${list(DELIVERY_CITIES)}, and smaller cities and towns.`,
    `Every piece is made to order in ${f.city} and sent by courier.`,
    days ? `Delivery takes ${days}, wherever you are in India: that includes the design, printing and the courier.` : "",
    homeCityLine(f.city) ?? "",
    "We don't quote a separate number of days for each city; your arrival dates are shown on the product page before you order.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** One question for the home page, product pages and the shipping page (FAQPage markup where it is shown). */
export function deliveryIndiaFaq(f: DeliveryIndiaFacts): { question: string; answer: string } {
  const days = totalDaysLine(f.window);
  return {
    question: `Do you deliver to ${list(DELIVERY_CITIES.slice(0, 6))}?`,
    answer: [
      `Yes. ${f.brand} delivers free to any address in India, including ${list(DELIVERY_CITIES)}, and smaller cities and towns.`,
      `Pieces are made in ${f.city}${days ? ` and arrive in ${days}` : ""}.`,
      homeCityLine(f.city) ?? "",
    ]
      .filter(Boolean)
      .join(" "),
  };
}
