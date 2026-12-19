import type { NextConfig } from "next";
import { HTML_LIMITED_BOTS } from "./lib/html-limited-bots";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  // Title, description and canonical always in <head>, never streamed into <body> (SEO plan C1,
  // 1 Dec 2026): OAI-SearchBot, PerplexityBot and ClaudeBot don't run JavaScript, and a live
  // OAI-SearchBot fetch of /products/solo-figurine got its canonical after </head>.
  // https://nextjs.org/docs/app/api-reference/config/next-config-js/htmlLimitedBots
  // Next's default bot list plus AI crawlers and Googlebot (lib/html-limited-bots.ts). Not /.*/:
  // that would make every customer wait for metadata too.
  htmlLimitedBots: HTML_LIMITED_BOTS,
  // PGlite ships a WASM Postgres build that must be loaded from node_modules
  // at runtime rather than bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // SQL migrations are read from disk on first database access.
  outputFileTracingIncludes: {
    "/**": ["./drizzle/**/*"],
  },
  async headers() {
    // Brand art, demo images and icons rarely change: cache for 30 days, then
    // revalidate in the background (better Core Web Vitals on repeat visits).
    const staticCache = [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }];
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/brand/:path*", headers: staticCache },
      { source: "/demo/:path*", headers: staticCache },
      { source: "/:file(favicon.svg|favicon.ico|apple-touch-icon.png|og-image-1200x630.png|hero-figurine.svg)", headers: staticCache },
    ];
  },
};

export default nextConfig;
