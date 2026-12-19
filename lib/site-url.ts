/**
 * Public origin of the site, for absolute links (payment callbacks, WhatsApp
 * messages). SITE_URL wins; otherwise derived from the proxy headers.
 */
export function siteOrigin(req?: Request): string {
  const configured = process.env.SITE_URL?.replace(/\/+$/, "");
  if (configured) return configured;
  if (!req) return "http://localhost:3000";
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}
