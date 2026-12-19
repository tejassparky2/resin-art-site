import { NextResponse, type NextRequest } from "next/server";
import { isSparky, sparkyNoindex, sparkyOldLink } from "@/lib/theme";
import { SOURCE_COOKIE, cityFromHeaders, classifyVisit, decodeAttribution, encodeAttribution, hasAdParams, withAdTouch, withCity, withRecentSource } from "@/lib/attribution";

// Keep in sync with lib/owner.ts.
const OWNER_COOKIE = "yi3d_owner";

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

/** A real page load in the browser — not a router prefetch or RSC fetch. */
function isPageView(request: NextRequest): boolean {
  const dest = request.headers.get("sec-fetch-dest");
  return (
    request.method === "GET" &&
    !request.nextUrl.searchParams.has("_rsc") &&
    !request.headers.has("rsc") &&
    !request.headers.has("next-router-prefetch") &&
    request.headers.get("purpose") !== "prefetch" &&
    (dest === null || dest === "document")
  );
}

/**
 * Anonymous device identity: every browser gets a random owner id on first
 * visit. Design sessions are stamped with it, and /chats + /images only show
 * that owner's data. No login involved.
 *
 * The first real page view also records where the visitor came from
 * (lib/attribution.ts), so leads and orders can show their source. A
 * "Direct" view shortly after a known arrival on the same connection keeps
 * that earlier source (withRecentSource). A later paid ad click (Google Ads,
 * Meta ads) is added as the latest ad touch without replacing that first
 * source, so admin → Ads can credit the order to the ad.
 */
export function proxy(request: NextRequest) {
  // Sparky3D Craft Co: old Shopify links go to today's page (permanent redirect).
  const moved = sparkyOldLink(request.nextUrl.pathname);
  if (moved) {
    const url = request.nextUrl.clone();
    url.pathname = moved;
    url.search = "";
    return NextResponse.redirect(url, 308);
  }
  const response = track(request);
  // Sparky3D Craft Co: pages it does not have are kept out of search (they also redirect above).
  if (sparkyNoindex(request.nextUrl.pathname)) response.headers.set("X-Robots-Tag", "noindex, follow");
  // yours3dindia.com: browsers remember to use HTTPS for a year (audit 1 Dec 2026). No
  // includeSubDomains or preload: other subdomains are managed separately. Sent on every page this
  // proxy sees; browsers ignore it over plain HTTP (localhost). Sparky3D Craft Co is unchanged.
  if (!isSparky()) response.headers.set("Strict-Transport-Security", HSTS);
  return response;
}

const HSTS = "max-age=31536000";

const CRAWLER_UA =
  /googlebot|adsbot-google|storebot-google|google-extended|bingbot|oai-searchbot|gptbot|chatgpt-user|perplexitybot|claudebot|anthropic-ai|applebot|facebookexternalhit|meta-externalagent|semrushbot|ahrefsbot|yandexbot|duckduckbot/i;

function track(request: NextRequest) {
  // Search and AI crawlers don't keep cookies; skip minting anonymous owner/source cookies for them.
  if (CRAWLER_UA.test(request.headers.get("user-agent") ?? "")) return NextResponse.next();
  const needsOwner = !request.cookies.has(OWNER_COOKIE);
  const pageView = isPageView(request);
  const needsSource = !request.cookies.has(SOURCE_COOKIE) && pageView;
  const adClick = pageView && !needsSource && hasAdParams(request.nextUrl.searchParams);
  if (!needsOwner && !needsSource && !adClick) return NextResponse.next();

  const id = needsOwner ? crypto.randomUUID() : null;
  const visit = () =>
    classifyVisit({
      url: request.url,
      referer: request.headers.get("referer"),
      userAgent: request.headers.get("user-agent"),
      ownHost: request.nextUrl.hostname,
    });
  // Their city (from Cloudflare) goes with the source, so leads and orders show where customers are.
  const city = cityFromHeaders(request.headers);
  const source = needsSource
    ? encodeAttribution(withCity(withRecentSource(request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip"), visit()), city))
    : adClick
      ? encodeAttribution(withCity(withAdTouch(decodeAttribution(request.cookies.get(SOURCE_COOKIE)?.value), visit()), city))
      : null;
  // Mutate the request too, so this very first render already sees the cookies.
  if (id) request.cookies.set(OWNER_COOKIE, id);
  if (source) request.cookies.set(SOURCE_COOKIE, source);
  const response = NextResponse.next({ request });
  if (id) response.cookies.set(OWNER_COOKIE, id, COOKIE_OPTS);
  if (source) response.cookies.set(SOURCE_COOKIE, source, { ...COOKIE_OPTS, maxAge: 60 * 60 * 24 * 90 });
  return response;
}

export const config = {
  // Also skip .jsonl / .jsonl.gz feeds (e.g. /feeds/openai-products.jsonl) so crawlers never get Set-Cookie headers.
  matcher: ["/((?!_next/static|_next/image|api/files|demo/|.*\\.(?:ico|png|svg|jpg|jpeg|webp|txt|xml|jsonl|gz)$).*)"],
};
