import Link from "next/link";
import { siteBase, jsonLd } from "@/lib/structured-data";
import { type SiteVideo, videoLd, videoPagePath, videosForPage } from "@/lib/videos";

/**
 * One real video (lib/videos.ts) with its VideoObject markup. Nothing downloads until the visitor
 * taps play (preload="none"), so it costs the page only the poster image.
 */
export function SiteVideoBlock({
  video,
  heading,
  linkToWatchPage = true,
}: {
  video: SiteVideo;
  heading?: string;
  linkToWatchPage?: boolean;
}) {
  return (
    <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6" data-testid="site-video">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(videoLd(video, siteBase())) }} />
      <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,18rem)_1fr]">
        <video
          controls
          playsInline
          preload="none"
          poster={video.poster}
          width={video.width}
          height={video.height}
          className="mx-auto aspect-[9/16] w-full max-w-[18rem] rounded-2xl bg-black object-cover"
          aria-label={video.title}
        >
          <source src={video.src} type="video/mp4" />
        </video>
        <div>
          <p className="text-xs font-bold tracking-wide text-accent uppercase">Video · {Math.round(video.durationSec)} sec</p>
          <h2 className="mt-1 text-xl font-semibold text-balance">{heading ?? video.title}</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{video.description}</p>
          <details className="mt-4 rounded-2xl border border-border bg-background p-4">
            <summary className="cursor-pointer text-sm font-semibold">What is said in the video</summary>
            <div className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
              {video.transcript.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </details>
          {linkToWatchPage && (
            <p className="mt-4 text-sm">
              <Link href={videoPagePath(video)} className="font-semibold text-accent underline underline-offset-4">
                Watch on its own page
              </Link>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/** Every real video meant for this page (lib/videos.ts `shownOn`), one under the other. */
export function PageVideos({ path, className }: { path: string; className?: string }) {
  const videos = videosForPage(path);
  if (!videos.length) return null;
  return (
    <div className={className} data-testid="page-videos">
      <div className="space-y-6">
        {videos.map((v) => (
          <SiteVideoBlock key={v.slug} video={v} />
        ))}
      </div>
    </div>
  );
}
