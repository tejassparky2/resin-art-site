"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, MessageCircle, ShoppingBag, Sparkles } from "lucide-react";
import { track } from "@/components/site/analytics";
import { cart } from "@/components/site/cart";
import { OrderPhotos } from "@/components/site/order-photos";
import { SizeVisualizer } from "@/components/site/size-visualizer";
import { UploadToStudio } from "@/components/site/upload-to-studio";
import { buttonClass } from "@/components/ui/button";
import { hasBulk } from "@/lib/site-types";
import { cn, formatInr, waLink, withInches } from "@/lib/utils";

type Size = { id: string; label: string; priceInr: number | null; bulkMinQty?: number | null; bulkPriceInr?: number | null };

/** Product page: pick a size → Add to cart (main), or design it first (secondary). */
export function BuyBox({ productId, productName, sizes, teamWhatsapp, popularSizeId, initialSizeId, sparky = false }: {
  productId: string;
  productName: string;
  sizes: Size[];
  teamWhatsapp?: string;
  /** The genuinely most-ordered size (real paid orders only), if any. */
  popularSizeId?: string | null;
  /** A size asked for in the link (?size=…), e.g. from a Google Shopping listing. */
  initialSizeId?: string;
  /** Sparky3D Craft Co wording (SITE_THEME=sparky). */
  sparky?: boolean;
}) {
  // Yours3D: the owner's pick is the 15 cm size (7 Dec 2026). Its badge says "Most popular" only when real
  // orders agree; otherwise "Recommended". No badge on other sizes. Sparky3D keeps the orders-only badge.
  const picked = sparky ? null : recommendedSizeId(sizes);
  const badgeId = sparky ? popularSizeId : picked ?? popularSizeId;
  const badgeText = badgeId && badgeId === popularSizeId ? "Most popular" : "Recommended";
  const [sizeId, setSizeId] = useState(() =>
    initialSizeId && sizes.some((s) => s.id === initialSizeId && s.priceInr) ? initialSizeId : defaultSize(sizes, sparky ? popularSizeId : picked),
  );
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const size = sizes.find((s) => s.id === sizeId);
  const buyable = Boolean(size?.priceInr);

  // Straight to the cart, so the next step (checkout) is right there.
  const add = () => {
    if (!size || !buyable || adding || uploading) return;
    setAdding(true);
    track("add_to_cart", { currency: "INR", value: size.priceInr, items: [{ item_id: productId, item_name: productName, item_variant: size.label, price: size.priceInr, quantity: 1 }] });
    cart.add(productId, size.id, photos);
    router.push("/cart");
  };
  // Optional photos for this piece — they travel with the cart line into the order.
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const ask = teamWhatsapp ? waLink(teamWhatsapp, `Hi! I'm interested in the ${productName}${size ? ` (${size.label})` : ""}.`) : null;
  // Gift buyers usually have one question before paying (likeness, date, size); a message from them opens a free WhatsApp reply window.
  const askQuestion = teamWhatsapp
    ? waLink(teamWhatsapp, `Hi! I have a question about the ${productName}${size ? ` (${size.label})` : ""} before I order:`)
    : null;

  return (
    <div>
      <UploadToStudio productId={productId} className="mt-6" sparky={sparky} />
      {sizes.length > 0 && (
        <fieldset className="mt-6">
          <legend className="text-sm font-semibold">{sparky ? "Pick a size" : "Choose a size"}</legend>
          <div className="mt-2 grid gap-2">
            {sizes.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === sizeId}
                onClick={() => setSizeId(s.id)}
                className={cn(
                  "flex items-center justify-between gap-4 rounded-2xl border bg-surface px-4 py-3 text-left text-sm transition",
                  s.id === sizeId ? "border-primary ring-2 ring-primary/30" : "border-border hover:bg-muted",
                )}
              >
                <span className="flex items-center gap-3">
                  <span className={cn("flex size-5 items-center justify-center rounded-full border", s.id === sizeId ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                    {s.id === sizeId && <Check className="size-3" />}
                  </span>
                  <span className="font-medium">{withInches(s.label)}</span>
                  {s.id === badgeId && (
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent" data-testid="popular-size">{badgeText}</span>
                  )}
                </span>
                <span className="font-bold whitespace-nowrap">{s.priceInr ? formatInr(s.priceInr) : "On request"}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <BulkPrices sizes={sizes} />
      <SizeVisualizer sizes={sizes} selectedId={sizeId} sparky={sparky} />

      {buyable && (
        <div className="mt-5 rounded-2xl border border-dashed border-border p-4" data-testid="photo-start">
          <p className="text-sm font-semibold">Your photo <span className="font-normal text-muted-foreground">(optional)</span></p>
          <p className="mt-0.5 mb-3 text-sm text-muted-foreground">
            {sparky
              ? "Send a sharp, bright photo with faces clearly visible. We make your design from it and send it on WhatsApp for your OK before printing. Photos can also come after you order."
              : "A clear, well-lit photo with the faces visible. We design your piece from it and send it to you on WhatsApp to approve before we print. You can also send photos after ordering."}
          </p>
          <OrderPhotos photos={photos} onBusy={setUploading} onAdd={(url) => setPhotos((p) => [...p, url])} onRemove={(url) => setPhotos((p) => p.filter((x) => x !== url))} />
        </div>
      )}

      <div className="mt-5 hidden flex-col gap-3 sm:flex">
        {buyable ? (
          <button type="button" data-buy-now onClick={add} disabled={adding || uploading} className={cn(buttonClass("primary", "lg"), "w-full")}>
            <ShoppingBag /> {uploading ? "Uploading your photo…" : <>Add to cart · {formatInr(size!.priceInr!)}</>}
          </button>
        ) : (
          ask && (
            <a href={ask} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("primary", "lg"), "w-full")}>
              <MessageCircle /> Ask for a price on WhatsApp
            </a>
          )
        )}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {sparky ? "Rather see it first?" : "Want to see it first?"}{" "}
        <Link href={`/studio?product=${productId}`} className="inline-flex items-center gap-1 font-semibold text-accent underline underline-offset-4">
          <Sparkles className="size-3.5" /> {sparky ? "Get a free preview" : "Try free AI previews"}
        </Link>
        {buyable && askQuestion && (
          <>
            {sparky ? " · Questions?" : " · Not sure yet?"}{" "}
            <a href={askQuestion} target="_blank" rel="noopener noreferrer" data-testid="ask-before-order" className="inline-flex items-center gap-1 font-semibold text-[#0b7a5b] underline underline-offset-4">
              <MessageCircle className="size-3.5" /> {sparky ? "WhatsApp us before ordering" : "Ask us on WhatsApp first"}
            </a>
          </>
        )}
      </p>

      {/* Phones: Add to cart is always one thumb away. Yours3D also keeps the free preview there
          (owner, 2 Dec 2026: keep both; many buyers come from WhatsApp and want to add to cart straight away). */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background px-4 py-3 shadow-[0_-10px_30px_-20px_rgb(17_18_20/0.35)] sm:hidden">
        {buyable && !sparky ? (
          <div className="flex gap-2">
            <Link href={`/studio?product=${productId}`} data-testid="sticky-preview" className={cn(buttonClass("outline", "lg"), "px-3.5 text-[15px]")}>
              <Sparkles /> Free preview
            </Link>
            <button type="button" data-buy-now onClick={add} disabled={adding || uploading} className={cn(buttonClass("primary", "lg"), "min-w-0 flex-1 px-3.5 text-[15px]")}>
              <span className="truncate">{uploading ? "Uploading…" : <>Add<span className="max-[359px]:hidden"> to cart</span> · {formatInr(size!.priceInr!)}</>}</span>
            </button>
          </div>
        ) : buyable ? (
          <button type="button" data-buy-now onClick={add} disabled={adding || uploading} className={cn(buttonClass("primary", "lg"), "w-full")}>
            <ShoppingBag /> {uploading ? "Uploading your photo…" : <>Add to cart · {formatInr(size!.priceInr!)}</>}
          </button>
        ) : (
          ask && (
            <a href={ask} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("primary", "lg"), "w-full")}>
              <MessageCircle /> Ask for a price on WhatsApp
            </a>
          )
        )}
      </div>
    </div>
  );
}

/** The 15 cm size, when the product has one with a price. */
function recommendedSizeId(sizes: Size[]): string | null {
  return sizes.find((s) => s.priceInr && /\b15\s?cm\b/i.test(s.label))?.id ?? null;
}

/**
 * Pre-selected size: the real most-popular one if we have the data; otherwise
 * the middle option (people tend to pick the middle of three — the
 * "compromise effect", Simonson 1989). Always one tap to change.
 */
function defaultSize(sizes: Size[], popular?: string | null): string {
  const priced = sizes.filter((s) => s.priceInr);
  if (popular && priced.some((s) => s.id === popular)) return popular;
  if (priced.length >= 3) return priced[Math.floor(priced.length / 2)].id;
  return priced[0]?.id ?? sizes[0]?.id ?? "";
}

/**
 * Bulk prices in their own box under the sizes (owner: kept apart from the
 * single-piece prices). The cart applies them automatically.
 */
function BulkPrices({ sizes }: { sizes: Size[] }) {
  const bulk = sizes.filter(hasBulk);
  if (bulk.length === 0) return null;
  const sameMin = bulk.every((s) => s.bulkMinQty === bulk[0].bulkMinQty) ? bulk[0].bulkMinQty : null;
  return (
    <div className="mt-3 rounded-2xl border border-mint/30 bg-mint-soft/50 px-4 py-3 text-sm" data-testid="bulk-prices">
      <p className="font-semibold">Bulk price{sameMin ? ` · ${sameMin} or more pieces` : ""}</p>
      <ul className="mt-1.5 space-y-1">
        {bulk.map((s) => (
          <li key={s.id} className="flex items-baseline justify-between gap-4">
            <span className="text-muted-foreground">{withInches(s.label)}</span>
            <span className="font-bold whitespace-nowrap text-mint">
              {formatInr(s.bulkPriceInr!)} each{sameMin ? "" : ` for ${s.bulkMinQty}+`}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-xs text-muted-foreground">Applied automatically in the cart; different designs of the same size count together.</p>
    </div>
  );
}
