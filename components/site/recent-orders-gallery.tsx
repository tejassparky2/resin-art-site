"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { filterByCity, panIndiaCities } from "@/lib/pan-india-proof";
import { cn } from "@/lib/utils";

export type RecentOrderCard = {
  id: string;
  imageUrl: string;
  src: string;
  srcSet?: string;
  sizesAttr?: string;
  width?: number;
  height?: number;
  alt: string;
  title: string;
  caption: string;
  city: string;
  monthLabel: string;
  productId: string | null;
  productName: string | null;
};

/**
 * Interactive masonry gallery for /recent-orders (Round 2 Exp 4, 7 Dec 2026).
 * Shows the city filter bar ONLY when >= 3 distinct real cities are tagged on
 * gallery items; otherwise renders the plain gallery with no filter bar.
 */
export function RecentOrdersGallery({ items }: { items: RecentOrderCard[] }) {
  const cities = useMemo(() => panIndiaCities(items), [items]);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const visible = useMemo(() => filterByCity(items, selectedCity), [items, selectedCity]);

  return (
    <div>
      {cities && (
        <div className="mb-6" data-testid="city-filter">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Filter by delivery city</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Filter recent orders by city">
            <button
              type="button"
              aria-pressed={selectedCity === null}
              data-testid="city-filter-all"
              onClick={() => setSelectedCity(null)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                selectedCity === null
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface text-foreground hover:border-primary",
              )}
            >
              All cities ({items.length})
            </button>
            {cities.map((c) => {
              const active = selectedCity === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={active}
                  data-testid={`city-filter-${c.key.replace(/[^a-z0-9]+/g, "-")}`}
                  onClick={() => setSelectedCity(c.key)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface text-foreground hover:border-primary",
                  )}
                >
                  <MapPin className="size-3.5" /> {c.city} ({c.count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ul className="columns-2 gap-4 sm:columns-3" data-testid="recent-orders">
        {visible.map((g) => (
          <li key={g.id} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-border bg-surface" data-testid="recent-order">
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={g.src}
                srcSet={g.srcSet}
                sizes={g.sizesAttr}
                alt={g.alt}
                width={g.width}
                height={g.height}
                loading="lazy"
                className="w-full"
              />
              <figcaption className="space-y-1 p-3">
                {(g.title || g.productName) && <p className="text-sm font-semibold">{g.title || g.productName}</p>}
                {g.caption && <p className="text-xs text-muted-foreground">{g.caption}</p>}
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  {g.city && (
                    <>
                      <MapPin className="size-3" /> {g.city} ·{" "}
                    </>
                  )}
                  {g.monthLabel}
                </p>
                {g.productId && g.productName && (
                  <Link href={`/products/${g.productId}`} className="inline-block text-xs font-semibold text-primary underline underline-offset-2">
                    See the {g.productName.toLowerCase()}
                  </Link>
                )}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </div>
  );
}
