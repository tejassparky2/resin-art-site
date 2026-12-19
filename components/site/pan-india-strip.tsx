import Link from "next/link";
import { MapPin } from "lucide-react";
import { panIndiaCities } from "@/lib/pan-india-proof";
import { isSparky } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Yours3D-only pan-India delivery proof strip (Round 2 Exp 4, 7 Dec 2026).
 * Uses ONLY real cities tagged on /recent-orders gallery items and renders NOTHING
 * until at least 3 distinct cities are tagged. Never shows on Sparky3D.
 */
export function PanIndiaDeliveryStrip({
  items,
  showLink = true,
  className,
}: {
  items: readonly { city?: string | null }[];
  showLink?: boolean;
  className?: string;
}) {
  if (isSparky()) return null;
  const cities = panIndiaCities(items);
  if (!cities) return null;
  const shown = cities.slice(0, 8);
  const extra = cities.length - shown.length;

  return (
    <div
      data-testid="pan-india-strip"
      className={cn("rounded-2xl border border-border bg-surface p-4 text-sm", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-foreground">
          <MapPin className="size-4 shrink-0 text-accent" />
          Real finished orders delivered across India
        </p>
        {showLink && (
          <Link href="/recent-orders" className="text-xs font-semibold text-accent underline underline-offset-4">
            See recent orders →
          </Link>
        )}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Cities we recently delivered to">
        {shown.map((c) => (
          <li
            key={c.key}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground"
          >
            {c.city}
          </li>
        ))}
        {extra > 0 && (
          <li className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground">
            +{extra} more
          </li>
        )}
      </ul>
    </div>
  );
}
