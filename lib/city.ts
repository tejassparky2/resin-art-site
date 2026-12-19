/**
 * The shop's home city, from settings.city. Yours3D is in Bengaluru (stored as
 * "Bangalore"), Sparky3D Craft Co in Delhi NCR. Pages that used to hard-code
 * Bengaluru ask this instead, so each shop talks about its own city.
 */
export type LocalCity = {
  /** Name for sentences: "Bengaluru", "Delhi NCR". */
  name: string;
  /** Word people search with: "Bangalore", "Delhi NCR". */
  search: string;
  /** Local landing page under /3d-miniature-<slug>. */
  slug: string;
  isBengaluru: boolean;
  /** Towns we name for local search (Delhi NCR is a region, not one city). */
  areas: string[];
};

const BENGALURU: LocalCity = {
  name: "Bengaluru",
  search: "Bangalore",
  slug: "bangalore",
  isBengaluru: true,
  areas: ["Indiranagar", "Koramangala", "Whitefield", "HSR Layout", "Jayanagar", "Rajajinagar", "Malleshwaram", "Electronic City"],
};
const DELHI: LocalCity = {
  name: "Delhi NCR",
  search: "Delhi NCR",
  slug: "delhi-ncr",
  isBengaluru: false,
  areas: ["Delhi", "New Delhi", "Gurugram", "Noida", "Greater Noida", "Ghaziabad", "Faridabad"],
};

export function localCity(city: string | undefined | null): LocalCity {
  const c = (city ?? "").trim().toLowerCase();
  if (!c || /bengaluru|bangalore/.test(c)) return BENGALURU;
  if (/delhi|ncr|gurugram|gurgaon|noida|ghaziabad|faridabad/.test(c)) return DELHI;
  const name = city!.trim();
  return { name, search: name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), isBengaluru: false, areas: [] };
}

/** Local pages that exist in the app (one route each). */
export const LOCAL_PAGE_SLUGS = ["bangalore", "delhi-ncr"] as const;

export function localPagePath(city: string | undefined | null): string | null {
  const { slug } = localCity(city);
  return (LOCAL_PAGE_SLUGS as readonly string[]).includes(slug) ? `/3d-miniature-${slug}` : null;
}
