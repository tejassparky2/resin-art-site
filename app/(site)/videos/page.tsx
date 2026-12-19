import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/data/site";
import { pageShareMeta } from "@/lib/seo";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { breadcrumbLd, jsonLd, siteBase } from "@/lib/structured-data";
import { isoDuration, siteVideos, VIDEOS_PATH, videoPagePath } from "@/lib/videos";

export const dynamic = "force-dynamic";

const TITLE = "Videos: real 3D figurines from photos";
const DESCRIPTION =
  "Short videos of real Yours 3D India prints: couple and baby figurines, name keychains, how to order on WhatsApp, and how a figurine is made from one photo.";

/** All real Yours3D videos (lib/videos.ts, 18 Dec 2026), each linking to its watch page. */
export async function generateMetadata(): Promise<Metadata> {
  if (!siteVideos().length) return { title: "Page not found", robots: { index: false } };
  const settings = await getSettings().catch(() => DEFAULT_SETTINGS);
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: VIDEOS_PATH },
    ...pageShareMeta({ title: TITLE, description: DESCRIPTION, url: VIDEOS_PATH, siteName: settings.brandName }),
  };
}

export default function VideosPage() {
  const videos = siteVideos();
  if (!videos.length) notFound();
  const base = siteBase();
  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Videos", path: VIDEOS_PATH },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: TITLE,
      itemListElement: videos.map((v, i) => ({ "@type": "ListItem", position: i + 1, url: `${base}${videoPagePath(v)}`, name: v.title })),
    },
  ];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <h1 className="text-3xl font-semibold text-balance sm:text-4xl">{TITLE}</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{DESCRIPTION}</p>
      <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" data-testid="video-list">
        {videos.map((v) => (
          <li key={v.slug}>
            <Link href={videoPagePath(v)} className="group block overflow-hidden rounded-2xl border border-border bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.poster} alt={v.title} width={v.width} height={v.height} loading="lazy" className="aspect-[9/16] w-full object-cover" />
              <div className="p-3">
                <p className="text-xs font-bold tracking-wide text-accent uppercase">
                  Video · {isoDuration(v.durationSec).replace(/^PT/, "").toLowerCase()}
                </p>
                <p className="mt-1 text-sm font-semibold group-hover:underline">{v.title}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
