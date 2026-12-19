import type { Metadata } from "next";
import { getSettings, listProducts } from "@/lib/data/site";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { localCity } from "@/lib/city";
import { fitSentences, homeDescription } from "@/lib/meta-text";
import { isSparky } from "@/lib/theme";

/** Share picture from the brand pack (public/og-image-1200x630.png). */
export const OG_IMAGE = { url: "/og-image-1200x630.png?v=2", width: 1200, height: 630, type: "image/png" };

/**
 * A page's own share card (Open Graph + X). A page that sets openGraph replaces the
 * layout's whole object, so the site name, locale and share picture are repeated here;
 * without them the page shared with no picture (GEO audit, 2 Dec 2026: /cake-topper).
 */
export function pageShareMeta(input: {
  title: string;
  description: string;
  url: string;
  siteName?: string;
  type?: "website" | "article";
}): Pick<Metadata, "openGraph" | "twitter"> {
  const { title, description, url, siteName, type = "website" } = input;
  return {
    openGraph: {
      title,
      description,
      url,
      ...(siteName ? { siteName } : {}),
      locale: "en_IN",
      type,
      images: [{ ...OG_IMAGE, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  };
}

/** Whole sentences of a description, up to 155 characters (Google cuts longer ones). */
export function fitDescription(text: string): string {
  return fitSentences(text.split(/(?<=[.!?])\s+/));
}

/**
 * Yours3D: gives a page its own share card (so a shared link doesn't show the home
 * page's title) and trims an over-long description to whole sentences. Sparky3D Craft
 * Co metadata is returned unchanged. `trim: false` keeps the description as written
 * (pages in the title test until about 25 Dec).
 */
export async function withShareCard(meta: Metadata, path: string, opts: { type?: "website" | "article"; trim?: boolean } = {}): Promise<Metadata> {
  if (isSparky()) return meta;
  const title = typeof meta.title === "string" ? meta.title : meta.title && "absolute" in meta.title ? meta.title.absolute : undefined;
  if (!title || typeof meta.description !== "string") return meta;
  const description = opts.trim === false ? meta.description : fitDescription(meta.description);
  const { brandName } = await getSettings().catch(() => DEFAULT_SETTINGS);
  return { ...meta, description, ...pageShareMeta({ title, description, url: path, siteName: brandName, type: opts.type }) };
}

/** Brand-level title and Open Graph fields, following /admin/settings. */
export async function brandMetadata(): Promise<{ title: string; description: string; openGraph: NonNullable<Metadata["openGraph"]> }> {
  // Static pages (e.g. 404) are prerendered at build time: no database then.
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const s = building ? DEFAULT_SETTINGS : await getSettings().catch(() => DEFAULT_SETTINGS);
  // The 404 page is built without the database: on yours3dindia.com it still says "Yours 3D India", the one brand name (audit 19 Dec 2026).
  const brandName = building && !isSparky() ? "Yours 3D India" : s.brandName;
  const city = s.city;
  const c = localCity(city);
  // Sparky3D Craft Co words its own title and summary (no copy of Yours3D's), led by the city people search with.
  const sparky = isSparky();
  // Yours3D: prices come from the live catalog (people and pets start at different prices), 155 characters at most.
  const description = sparky
    ? `${brandName} is a 3D print studio in ${c.name}: custom 3D miniature statues of you, your partner, family or pet from one photo. Free design preview, delivered across ${c.areas.length ? c.areas.filter((t) => t !== "New Delhi").slice(0, 4).join(", ") : c.name} and all of India.`
    : homeDescription(building ? [] : await listProducts().catch(() => []), city);
  // "3D miniature" and "3D statue" are the words Indians search for (Google Trends, India, 2026);
  // "figurine" and "3D selfie" barely register, so they stay in the body copy only.
  // Yours3D's title fits Google's ~60 characters (it was 78 and got cut, audit 1 Dec 2026).
  const title = sparky
    ? `3D Miniature Statue from Photo in ${c.search} | ${brandName}`
    : `Custom 3D Miniature Statue from Your Photo | ${brandName}`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: brandName,
      locale: "en_IN",
      type: "website",
      images: [{ ...OG_IMAGE, alt: title }],
    },
  };
}
