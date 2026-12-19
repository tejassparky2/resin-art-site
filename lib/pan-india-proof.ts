/**
 * Pan-India delivery proof helpers (Round 2 Exp 4, 7 Dec 2026).
 * Strictly uses ONLY cities actually tagged on /recent-orders gallery items in the DB.
 * Shows nothing until at least MIN_PAN_INDIA_CITIES (3) distinct cities are tagged.
 * Never invents, defaults or guesses a city name.
 */
export const MIN_PAN_INDIA_CITIES = 3;

export type CityTag = {
  /** Clean display casing from the first matching gallery item. */
  city: string;
  /** Lowercased normalized key for deduplication and filtering. */
  key: string;
  count: number;
};

export function normalizeCity(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ");
}

export function cityKey(raw: string | null | undefined): string {
  return normalizeCity(raw).toLowerCase();
}

/** Distinct non-empty cities tagged on gallery items, most frequent first. */
export function taggedCities(items: readonly { city?: string | null }[]): CityTag[] {
  const map = new Map<string, CityTag>();
  for (const item of items) {
    const clean = normalizeCity(item.city);
    if (!clean) continue;
    const key = clean.toLowerCase();
    const existing = map.get(key);
    if (existing) existing.count += 1;
    else map.set(key, { city: clean, key, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

/**
 * Returns the tagged city list ONLY when at least 3 distinct cities exist on
 * /recent-orders items; otherwise returns null so UI renders nothing.
 */
export function panIndiaCities(items: readonly { city?: string | null }[]): CityTag[] | null {
  const cities = taggedCities(items);
  return cities.length >= MIN_PAN_INDIA_CITIES ? cities : null;
}

/** Filters gallery items by normalized city key, or returns all items when key is null. */
export function filterByCity<T extends { city?: string | null }>(items: readonly T[], selectedKey: string | null): T[] {
  if (!selectedKey) return [...items];
  const target = selectedKey.toLowerCase();
  return items.filter((item) => cityKey(item.city) === target);
}
