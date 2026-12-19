import { BadgeCheck } from "lucide-react";
import { ZoomableImage } from "@/components/studio/cards";
import type { ReviewRow } from "@/lib/data/reviews";
import { cn } from "@/lib/utils";

/**
 * Read-only stars (supports halves via a clipped gold layer). Uses crisp CSS
 * star glyphs instead of 10 inline SVGs per rating, cutting ~130 KB of HTML +
 * RSC payload off the home and product pages.
 */
export function Stars({ value, className, label }: { value: number; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span
      className={cn("relative inline-block leading-none tracking-[0.06em] select-none", className)}
      role="img"
      aria-label={label ?? `${value.toFixed(1)} out of 5 stars`}
    >
      <span className="text-border" aria-hidden="true">★★★★★</span>
      <span className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap text-gold" style={{ width: `${pct}%` }} aria-hidden="true">
        ★★★★★
      </span>
    </span>
  );
}

export function RatingLine({ average, count, className }: { average: number; count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", className)}>
      <Stars value={average} />
      <span className="font-semibold">{average.toFixed(1)}</span>
      <span className="text-muted-foreground">({count} review{count === 1 ? "" : "s"})</span>
    </span>
  );
}

/** Rows for the breakdown, 5 stars first: each row's count and its bar width (% of all reviews). */
export function starRows(counts: number[]): { stars: number; count: number; pct: number }[] {
  const total = counts.reduce((a, b) => a + b, 0);
  return [5, 4, 3, 2, 1].map((stars) => {
    const n = counts[stars - 1] ?? 0;
    return { stars, count: n, pct: total ? Math.round((n / total) * 100) : 0 };
  });
}

/**
 * The review summary box: big average, stars, "Based on N reviews", then one
 * bar per star rating (5★ to 1★) with its count. Counts are the live approved
 * reviews, so a new review changes it straight away.
 */
export function RatingBreakdown({ counts, className }: { counts: number[]; className?: string }) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  const average = counts.reduce((sum, n, i) => sum + n * (i + 1), 0) / total;
  return (
    <div className={cn("rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)] sm:p-6", className)} data-testid="rating-breakdown">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-4xl font-semibold leading-none">{average.toFixed(1)}</span>
        <div>
          <Stars value={average} className="text-xl" />
          <p className="mt-1 text-sm text-muted-foreground">
            {average.toFixed(2)} out of 5 · based on {total} review{total === 1 ? "" : "s"}
          </p>
        </div>
      </div>
      <ul className="mt-4 space-y-2">
        {starRows(counts).map((r) => (
          <li key={r.stars} className="flex items-center gap-3 text-sm">
            <Stars value={r.stars} label={`${r.stars} star${r.stars === 1 ? "" : "s"}`} className="shrink-0 text-sm" />
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <span className="block h-full rounded-full bg-gold" style={{ width: `${r.pct}%` }} />
            </span>
            <span className="w-6 text-right tabular-nums text-muted-foreground">
              {r.count}
              <span className="sr-only"> {r.stars}-star review{r.count === 1 ? "" : "s"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function ReviewCard({ review: r, productName, brandName }: { review: ReviewRow; productName?: string; brandName: string }) {
  return (
    <article className="y3d-reveal flex flex-col gap-3 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]" data-testid="review">
      <div className="flex items-center justify-between gap-3">
        <Stars value={r.rating} label={`${r.rating} out of 5 stars`} className="text-base" />
        <time className="text-xs text-muted-foreground" dateTime={new Date(r.createdAt).toISOString()}>
          {dateFmt.format(new Date(r.createdAt))}
        </time>
      </div>
      <p className="text-[15px] leading-relaxed whitespace-pre-line break-words">{r.body}</p>
      {r.photoUrl && (
        <ZoomableImage
          src={r.photoUrl}
          alt={`Photo from ${r.name}`}
          sizes="112px"
          triggerClassName="w-28"
          className="aspect-square w-28 rounded-2xl border border-border object-cover"
        />
      )}
      {r.proofUrl && (
        <div className="flex items-center gap-3" data-testid="review-proof">
          <ZoomableImage
            src={r.proofUrl}
            alt={`${r.name}'s WhatsApp message to us`}
            sizes="56px"
            triggerClassName="w-14 shrink-0"
            className="aspect-[9/16] w-14 rounded-xl border border-border object-cover object-top"
          />
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-mint">Their WhatsApp message to us</span>
            <br />
            Tap to see the screenshot.
          </p>
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-semibold">{r.name}</span>
        {r.city && <span className="text-muted-foreground">· {r.city}</span>}
        {r.orderId ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-mint">
            <BadgeCheck className="size-3.5" /> Verified buyer
          </span>
        ) : r.source && r.source !== "site" ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-mint" data-testid="review-source">
            <BadgeCheck className="size-3.5" /> Verified customer · via {r.source === "whatsapp" ? "WhatsApp" : r.source === "instagram" ? "Instagram" : "in person"}
          </span>
        ) : null}
        {productName && <span className="w-full text-xs text-muted-foreground">on {productName}</span>}
      </div>
      {r.reply && (
        <div className="rounded-2xl bg-muted px-4 py-3 text-sm">
          <p className="text-xs font-semibold text-accent">Reply from {brandName}</p>
          <p className="mt-1 whitespace-pre-line">{r.reply}</p>
        </div>
      )}
    </article>
  );
}
