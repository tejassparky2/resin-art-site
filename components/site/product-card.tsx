import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RatingLine } from "@/components/site/reviews";
import { Tilt } from "@/components/ui/tilt";
import type { RatingSummary } from "@/lib/data/reviews";
import { isNameItem, startingPrice, type Product } from "@/lib/site-types";
import { cn, formatInr } from "@/lib/utils";
import { responsive } from "@/lib/img";

const TILE_BG = ["bg-primary-soft", "bg-muted", "bg-accent-soft", "bg-[#e9e2d6]"];

/** Catalog tile: the whole card opens the product page. */
export function ProductCard({ product: p, index = 0, rating, className, imageSizes }: {
  product: Product;
  index?: number;
  rating?: RatingSummary;
  className?: string;
  imageSizes?: string;
}) {
  const from = startingPrice(p);
  return (
    // Scroll reveal on the wrapper: the card itself keeps its 3D hover tilt.
    <div className={cn("y3d-reveal", className)} style={{ "--i": index % 3 } as React.CSSProperties}>
    <Tilt className="h-full rounded-3xl">
    <Link
      href={`/products/${p.id}`}
      data-testid="product-card"
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-surface shadow-[var(--shadow-soft)] transition-shadow duration-500 hover:shadow-[0_30px_60px_-28px_rgb(17_18_20/0.45)]"
    >
      <div className={cn("relative aspect-[4/3] overflow-hidden", TILE_BG[index % TILE_BG.length])}>
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...responsive(p.imageUrl, imageSizes ?? "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 80vw", 720, 960)} alt={isNameItem(p) ? `${p.name}: 3D printed name money box` : `${p.name}, custom 3D miniature`} loading="lazy" className="y3d-parallax size-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/brand/mark.svg" alt="" className="mx-auto h-full object-contain p-6 transition duration-500 group-hover:scale-105" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="text-xl font-bold">{p.name}</h3>
        {p.tagline && <p className="mt-1 text-sm font-medium text-accent">{p.tagline}</p>}
        {rating && rating.count > 0 && <RatingLine average={rating.average} count={rating.count} className="mt-1.5 text-xs" />}
        {p.description && (
          <p className="mt-3 line-clamp-3 text-sm whitespace-pre-line text-muted-foreground">{p.description}</p>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <span className="text-sm whitespace-nowrap">
            {from ? (
              <>
                <span className="text-muted-foreground">from </span>
                <span className="text-lg font-bold">{formatInr(from)}</span>
              </>
            ) : (
              <span className="font-semibold text-muted-foreground">Custom quote</span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap text-accent transition-all group-hover:gap-2">
            View details <ArrowRight className="size-4" />
          </span>
        </div>
      </div>
    </Link>
    </Tilt>
    </div>
  );
}
