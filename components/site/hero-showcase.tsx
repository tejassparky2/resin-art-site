import Link from "next/link";
import { responsive } from "@/lib/img";
import { cn } from "@/lib/utils";

type Photo = { id: string; name: string; src: string };

/** Which catalog photos lead the hero, best first (falls back to catalog order). */
const PREFERRED = ["couple-figurine", "solo-figurine", "religious-models", "pet-figurine", "family-figurine"];

/**
 * Hero picture: three real catalog photos fanned out like prints on a table.
 * Plain server-rendered images — no JavaScript — so the page is interactive
 * immediately on phones (the previous three.js mascot blocked the main thread
 * for ~2.6 s on a mid-range phone in Lighthouse). The middle photo is the LCP
 * image, so it loads eagerly at high priority.
 */
export function HeroShowcase({ photos, className }: { photos: Photo[]; className?: string }) {
  const unique = [...new Map(photos.map((p) => [p.id, p])).values()];
  const ranked = [
    ...PREFERRED.map((id) => unique.find((p) => p.id === id)).filter((p): p is Photo => Boolean(p)),
    ...unique.filter((p) => !PREFERRED.includes(p.id)),
  ];
  const [center, left, right] = ranked;
  if (!center) return null;

  const card = (p: Photo, pos: "left" | "center" | "right") => (
    <Link
      key={p.id}
      href={`/products/${p.id}`}
      className={cn(
        "group absolute overflow-hidden rounded-[1.6rem] border border-white/15 bg-white/5 shadow-[0_30px_60px_-25px_rgb(0_0_0/0.8)] transition duration-500 hover:z-20 hover:-translate-y-1",
        pos === "center" && "left-1/2 top-[4%] z-10 w-[56%] -translate-x-1/2",
        pos === "left" && "left-[2%] top-[18%] w-[40%] -rotate-6",
        pos === "right" && "right-[2%] top-[18%] w-[40%] rotate-6",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...responsive(p.src, pos === "center" ? "(min-width: 640px) 290px, 56vw" : "(min-width: 640px) 210px, 40vw", 480, 720)}
        alt={`${p.name}, a custom 3D printed miniature from a photo`}
        width={540}
        height={720}
        loading={pos === "center" ? "eager" : "lazy"}
        fetchPriority={pos === "center" ? "high" : "auto"}
        decoding="async"
        className="aspect-[3/4] w-full object-cover transition duration-500 group-hover:scale-105"
      />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pt-8 pb-2.5 text-xs font-semibold text-white sm:text-sm">
        {p.name}
      </span>
    </Link>
  );

  return (
    <div data-testid="hero-showcase" className={cn("relative mx-auto aspect-[5/4] w-full", className)}>
      {left && card(left, "left")}
      {right && card(right, "right")}
      {card(center, "center")}
    </div>
  );
}
