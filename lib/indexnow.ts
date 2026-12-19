/**
 * IndexNow (Bing, and through Bing's index part of ChatGPT search and
 * Copilot): tell the engines which pages changed instead of waiting for the
 * next crawl. The key file public/<key>.txt is served at the site root and
 * is public by design: it proves the site is ours. Pure helpers here; the
 * network call lives in scripts/indexnow.ts and is run by hand after a deploy.
 */
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_KEY_FILE = /^[0-9a-f]{32}\.txt$/;
/** IndexNow accepts up to 10,000 URLs in one request. */
export const INDEXNOW_MAX_URLS = 10_000;

/** "https://yours3dindia.com/" → "https://yours3dindia.com"; throws on anything that isn't an http(s) origin. */
export function indexNowSite(input: string): string {
  const url = new URL(input);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error(`Not a website address: ${input}`);
  return url.origin;
}

/**
 * Paths ("/cake-topper") or full URLs → absolute URLs on `site`, without
 * duplicates, blanks or # comments. A URL on another host is refused: the
 * key only proves ownership of this site.
 */
export function indexNowUrls(site: string, entries: string[]): string[] {
  const origin = indexNowSite(site);
  const out = new Set<string>();
  for (const raw of entries) {
    const entry = raw.trim();
    if (!entry || entry.startsWith("#")) continue;
    const url = new URL(entry, `${origin}/`);
    if (url.origin !== origin) throw new Error(`${entry} is not on ${origin}`);
    url.hash = "";
    out.add(url.toString());
  }
  if (out.size > INDEXNOW_MAX_URLS) throw new Error(`Too many URLs (${out.size}); IndexNow takes ${INDEXNOW_MAX_URLS} at most`);
  return [...out];
}

/** The JSON body IndexNow expects. */
export function indexNowPayload(site: string, key: string, entries: string[]): { host: string; key: string; keyLocation: string; urlList: string[] } {
  const origin = indexNowSite(site);
  if (!/^[0-9a-f]{32}$/.test(key)) throw new Error("The IndexNow key must be 32 hex characters");
  return { host: new URL(origin).host, key, keyLocation: `${origin}/${key}.txt`, urlList: indexNowUrls(origin, entries) };
}
