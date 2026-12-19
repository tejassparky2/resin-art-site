import type { Metadata, Viewport } from "next";
import { Archivo, Lora, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Analytics } from "@/components/site/analytics";
import { GyroAuto } from "@/components/site/gyro";
import { getSettings } from "@/lib/data/site";
import { publicMetaConfig } from "@/lib/meta";
import { adsLeadSendTo } from "@/lib/google-analytics";
import { brandMetadata, OG_IMAGE } from "@/lib/seo";
import { isSparky, siteTheme } from "@/lib/theme";

// Brand pack: Lora for headings (matches the wordmark), a clean sans for text.
const display = Lora({
  variable: "--font-display-face",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const body = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

// Sparky3D Craft Co (SITE_THEME=sparky): one chunky grotesk for everything.
// Not preloaded, so yours3dindia.com never downloads it.
const sparky = Archivo({
  variable: "--font-sparky",
  subsets: ["latin"],
  axes: ["wdth"],
  preload: false,
});

/** Titles and share cards follow the brand name set in /admin/settings. */
export async function generateMetadata(): Promise<Metadata> {
  const { title, description, openGraph } = await brandMetadata();
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const { domainVerification } = building ? { domainVerification: "" } : await publicMetaConfig();
  const siteName = openGraph.siteName ?? title;
  return {
    metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
    applicationName: siteName,
    title: { default: title, template: `%s · ${siteName}` },
    description,
    openGraph,
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
    // Favicons + manifest from the brand pack, served from the site root.
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/favicon.svg", type: "image/svg+xml" },
      ],
      apple: "/apple-touch-icon.png",
    },
    manifest: "/site.webmanifest",
    // Meta Business Manager domain verification (set in /admin/meta).
    ...(domainVerification ? { other: { "facebook-domain-verification": domainVerification } } : {}),
  };
}

export const viewport: Viewport = {
  themeColor: "#111214",
  colorScheme: "light",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Static pages (404) are prerendered at build time without a database.
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const ga4Id = building ? "" : await getSettings().then((s) => s.ga4Id).catch(() => "");
  const meta = building ? { pixelId: "" } : await publicMetaConfig();
  const adsLead = building ? "" : await adsLeadSendTo().catch(() => "");
  const theme = siteTheme();
  const fonts = theme === "sparky" ? sparky.variable : `${display.variable} ${body.variable}`;
  return (
    <html lang="en" data-theme={theme === "sparky" ? "sparky" : undefined} className={`${fonts} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <GyroAuto />
        {/* Yours3D: no Google tag or Meta Pixel on /admin (the owner's visits were counted as organic traffic). */}
        <Analytics id={ga4Id} metaPixelId={meta.pixelId} adsLead={adsLead} excludeAdmin={!isSparky()} deferVendorScripts={!isSparky()} />
        {children}
      </body>
    </html>
  );
}
