/**
 * Google "Favorites" (formerly Preferred sources, renamed 1 Dec 2026): a person who adds the site sees it more
 * often as a supporting link in AI Mode and AI Overviews, with a "Favorite" badge. Google's no-script link:
 * https://developers.google.com/search/docs/appearance/favorites (SEO news, 18 Dec 2026).
 */
export function googleFavoritesUrl(siteUrl: string): string {
  let host = siteUrl.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  try {
    host = new URL(siteUrl).host;
  } catch {
    // keep the plain host worked out above
  }
  host = host.replace(/^www\./, "");
  return `https://www.google.com/preferences/favorites?q=${encodeURIComponent(host)}`;
}
