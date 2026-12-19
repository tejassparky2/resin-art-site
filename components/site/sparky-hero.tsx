import Link from "next/link";
import { ArrowRight, ShoppingBag, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { responsive } from "@/lib/img";
import { cn, formatInr } from "@/lib/utils";

type Photo = { id: string; name: string; src: string };

const PREFERRED = ["couple-figurine", "solo-figurine", "religious-models", "pet-figurine", "family-figurine"];

/**
 * Sparky3D Craft Co home hero (SITE_THEME=sparky): street-pop poster.
 * Huge uppercase type on white, an orange slab, real catalog photos pinned
 * like stickers with hard black shadows, and a ticker tape underneath.
 * Server-rendered, no JavaScript; the first photo is the LCP image.
 */
export function SparkyHero({
  brandName,
  city,
  photos,
  fromPrice,
  keychainFrom,
  arrives,
}: {
  brandName: string;
  city: string;
  photos: Photo[];
  fromPrice: number | null;
  keychainFrom: number | null;
  arrives: string | null;
}) {
  const unique = [...new Map(photos.map((p) => [p.id, p])).values()];
  const ranked = [
    ...PREFERRED.map((id) => unique.find((p) => p.id === id)).filter((p): p is Photo => Boolean(p)),
    ...unique.filter((p) => !PREFERRED.includes(p.id)),
  ].slice(0, 3);

  const ticker = [
    "Free AI design preview",
    "Approve before we print",
    `Made in ${city}`,
    "Free delivery across India",
    "Colours printed in, never painted",
    "Real humans on WhatsApp",
  ];

  const pin = (p: Photo, i: number) => (
    <Link
      key={p.id}
      href={`/products/${p.id}`}
      className={cn(
        "group absolute block border-[3px] border-[#0a0a0a] bg-white p-1.5 shadow-[6px_6px_0_#0a0a0a] transition duration-200 hover:z-20 hover:-translate-y-1 hover:shadow-[9px_9px_0_#0a0a0a]",
        i === 0 && "top-[6%] left-[22%] z-10 w-[52%] -rotate-2",
        i === 1 && "top-[30%] left-0 w-[38%] rotate-[-7deg]",
        i === 2 && "top-[34%] right-0 w-[38%] rotate-[6deg]",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        {...responsive(p.src, i === 0 ? "(min-width: 768px) 280px, 52vw" : "(min-width: 768px) 200px, 38vw", 480, 720)}
        alt={`${p.name} — custom 3D printed miniature from a photo`}
        width={540}
        height={675}
        loading={i === 0 ? "eager" : "lazy"}
        fetchPriority={i === 0 ? "high" : "auto"}
        decoding="async"
        className="aspect-[4/5] w-full object-cover"
      />
      <span className="mt-1.5 block truncate px-0.5 pb-0.5 text-[11px] font-extrabold tracking-wide text-[#0a0a0a] uppercase sm:text-xs">
        {p.name}
      </span>
    </Link>
  );

  return (
    <section className="relative overflow-hidden border-b-[3px] border-[#0a0a0a] bg-white" data-testid="sparky-hero">
      {/* Orange slab behind the photos */}
      <div aria-hidden="true" className="absolute top-0 right-0 hidden h-full w-[42%] bg-[var(--orange)] md:block" />
      <div aria-hidden="true" className="bg-dots absolute inset-0 [mask-image:linear-gradient(to_right,black,transparent_60%)]" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-12 sm:px-6 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:pt-16 md:pb-20">
        <div>
          <span className="inline-flex -rotate-2 items-center gap-1.5 bg-[#0a0a0a] px-3 py-1.5 text-xs font-extrabold tracking-[0.12em] text-[var(--orange)] uppercase">
            <Sparkles className="size-3.5" /> 3D print studio · {city}
          </span>
          <h1 className="mt-5 text-[2.9rem] sm:text-6xl md:text-5xl lg:text-6xl xl:text-7xl">
            Your photo.
            <br />
            <span className="relative isolate inline-block">
              <span aria-hidden="true" className="absolute inset-x-[-0.15em] bottom-[0.06em] -z-10 h-[0.5em] -rotate-1 bg-[var(--orange)]" />
              3D printed.
            </span>
            <br />
            Delivered.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-[#2a2a2a]" data-testid="hero-facts">
            Send us one photo and {brandName} turns it into a 3D printed figure: just you, the two of you, the whole family or your pet.
            {fromPrice ? ` Figures start at ${formatInr(fromPrice)}, with a name base and delivery included.` : " A name base and delivery are included."}
            {keychainFrom ? ` Keychains from ${formatInr(keychainFrom)}.` : ""}
            {" "}You get a free preview first, and the colour is in the filament, not painted on.
            {arrives ? ` Ordered today, it reaches you ${arrives}.` : ""}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "h-14 text-base")}>
              <Sparkles /> Start your design <ArrowRight />
            </Link>
            <Link href="/products" className={cn(buttonClass("outline", "lg"), "h-14 border-[#0a0a0a] bg-white text-base shadow-[3px_3px_0_#0a0a0a]")}>
              <ShoppingBag /> Shop the catalog
            </Link>
          </div>
        </div>

        {ranked.length > 0 && (
          <div className="relative mx-auto aspect-[1/1] w-full max-w-[26rem] md:max-w-none" data-testid="hero-showcase">
            {ranked.map((p, i) => pin(p, i))}
            {fromPrice ? (
              <span className="absolute right-[4%] bottom-[4%] z-20 rotate-[8deg] border-[3px] border-[#0a0a0a] bg-[var(--sun)] px-3 py-2 text-center text-sm leading-tight font-black text-[#0a0a0a] uppercase shadow-[4px_4px_0_#0a0a0a]">
                From
                <br />
                <span className="text-xl">{formatInr(fromPrice)}</span>
              </span>
            ) : null}
            <span className="absolute bottom-[8%] left-[6%] z-20 -rotate-[5deg] border-[3px] border-[#0a0a0a] bg-white px-2.5 py-1.5 text-xs font-black text-[#0a0a0a] uppercase shadow-[4px_4px_0_#0a0a0a]">
              Free preview ✦
            </span>
          </div>
        )}
      </div>

      {/* Ticker tape */}
      <div className="relative overflow-hidden border-t-[3px] border-[#0a0a0a] bg-[#0a0a0a] py-3" aria-label="Why order from us">
        <div className="sp-marquee flex w-max gap-8 pr-8 text-sm font-extrabold tracking-[0.1em] whitespace-nowrap text-[var(--orange)] uppercase">
          {[...ticker, ...ticker].map((t, i) => (
            <span key={i} aria-hidden={i >= ticker.length ? true : undefined} className="inline-flex items-center gap-8">
              {t} <span className="text-white">✦</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
