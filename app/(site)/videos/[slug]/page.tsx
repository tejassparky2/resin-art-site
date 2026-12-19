import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { SiteVideoBlock } from "@/components/site/site-video";
import { buttonClass } from "@/components/ui/button";
import { getSettings } from "@/lib/data/site";
import { fitDescription, pageShareMeta } from "@/lib/seo";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { breadcrumbLd, jsonLd } from "@/lib/structured-data";
import { videoBySlug, videoPagePath } from "@/lib/videos";

export const dynamic = "force-dynamic";

/**
 * Watch page for one real Yours3D video (lib/videos.ts, 18 Dec 2026). The video is the main content here,
 * which is what Google needs to index a page as a video; product pages show the same video lower down.
 */
export async function generateMetadata({ params }: PageProps<"/videos/[slug]">): Promise<Metadata> {
  const video = videoBySlug((await params).slug);
  if (!video) return { title: "Page not found", robots: { index: false } };
  const settings = await getSettings().catch(() => DEFAULT_SETTINGS);
  const path = videoPagePath(video);
  const title = `${video.title} (video)`;
  const share = pageShareMeta({ title, description: video.description, url: path, siteName: settings.brandName, type: "website" });
  return {
    title,
    description: fitDescription(video.description),
    alternates: { canonical: path },
    ...share,
    openGraph: {
      ...share.openGraph,
      images: [{ url: video.poster, width: video.width, height: video.height, alt: video.title }],
      videos: [{ url: video.src, width: video.width, height: video.height, type: "video/mp4" }],
    },
  };
}

export default async function VideoPage({ params }: PageProps<"/videos/[slug]">) {
  const video = videoBySlug((await params).slug);
  if (!video) notFound();
  const productPath = `/products/${video.productId}`;
  const ld = breadcrumbLd([
    { name: "Home", path: "/" },
    { name: video.productLabel.split(":")[0], path: productPath },
    { name: "Video", path: videoPagePath(video) },
  ]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <ChevronRight className="size-3.5" />
        <Link href={productPath} className="hover:text-foreground">{video.productLabel.split(":")[0]}</Link>
        <ChevronRight className="size-3.5" />
        <span>Video</span>
      </nav>
      <h1 className="mt-4 text-3xl font-semibold text-balance sm:text-4xl">{video.title}</h1>
      <div className="mt-6">
        <SiteVideoBlock video={video} heading="About this video" linkToWatchPage={false} />
      </div>
      <p className="mt-8 flex flex-wrap gap-3">
        <Link href={productPath} className={buttonClass("primary", "lg")}>{video.productLabel}</Link>
        <Link href="/studio" className={buttonClass("outline", "lg")}>Get a free design preview</Link>
      </p>
      <p className="mt-6 text-sm">
        <Link href="/videos" className="font-semibold text-accent underline underline-offset-4">All videos of real prints</Link>
      </p>
    </div>
  );
}
