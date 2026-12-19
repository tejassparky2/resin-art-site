"use client";

import { useRef, useState } from "react";
import { ZoomableImage } from "@/components/studio/cards";
import { sizedSrc } from "@/lib/img";
import { cn } from "@/lib/utils";

/**
 * Product photos: swipe (phones) or tap a thumbnail; tap a photo to enlarge.
 * The first photo is the page's main image (loaded first, for LCP).
 */
export function ProductGallery({ images, alt, sizes = "(min-width: 768px) 50vw, 100vw" }: { images: string[]; alt: string; sizes?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const show = (i: number) => {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
    setIndex(i);
  };

  return (
    <div data-testid="product-gallery">
      <div className="overflow-hidden rounded-3xl border border-border bg-surface shadow-[var(--shadow-lift)]">
        <div
          ref={track}
          className="scrollbar-none flex snap-x snap-mandatory overflow-x-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
          }}
          aria-label="Product photos"
          role="region"
        >
          {images.map((src, i) => (
            <div key={src} className="w-full shrink-0 snap-center">
              <ZoomableImage
                src={src}
                alt={i === 0 ? alt : `${alt} (photo ${i + 1})`}
                sizes={sizes}
                priority={i === 0}
                triggerClassName="w-full"
                className="aspect-square w-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-none" role="group" aria-label="Choose a photo">
        {images.map((src, i) => (
          <button
            key={src}
            type="button"
            aria-pressed={i === index}
            aria-label={`Show photo ${i + 1}`}
            onClick={() => show(i)}
            className={cn(
              "size-16 shrink-0 overflow-hidden rounded-xl border-2 bg-surface transition",
              i === index ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sizedSrc(src, 160)} alt="" loading="lazy" className="size-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
