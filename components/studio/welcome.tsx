"use client";

import { useRef, useState } from "react";
import { ArrowRight, CalendarClock, ImagePlus, MessageCircle, Sparkles } from "lucide-react";
import { track } from "@/components/site/analytics";
import { buttonClass } from "@/components/ui/button";
import { Spinner } from "@/components/ui/primitives";
import { Tilt } from "@/components/ui/tilt";
import { cn, formatInr, waLink } from "@/lib/utils";

export type StudioProduct = { id?: string; name: string; imageUrl: string | null; bobblehead?: boolean };

export type ShowcaseCard = { id: string; name: string; imageUrl: string | null; fromInr: number | null };

/** What an ad visitor needs to see before uploading (sales plan, 11 Nov 2026). */
export type WelcomeFacts = {
  /** Starting price of the chosen product (or the solo figurine). */
  fromInr: number | null;
  /** "7–10 days, often sooner", from the owner's delivery settings. */
  delivery: string | null;
  city: string | null;
  /** Yours3D: "Delivered free anywhere in India" beside the price. */
  freeDelivery?: boolean;
  /** "Order by Sun, 13 Dec for delivery before Christmas"; null once the cut-off has passed. */
  orderBy?: string | null;
  /** A real customer's photo → the design they approved → the real print. */
  proof: { photo?: string; design?: string; print: string; title: string } | null;
  /** Yours3D: show the New Year quick-starts (QUICK_STARTS). Sparky3D Craft Co never does. */
  quickStarts?: boolean;
};

/**
 * New Year plan (8 Dec 2026): two tappable ideas in the customer's own words.
 * The label is on the button; the text is what goes into the chat. Gym and
 * travel props are free like other props (lib/ai/prompt.ts).
 */
export const QUICK_STARTS: { label: string; text: string }[] = [
  { label: "Gym mini-me", text: "I'd like a mini-me of me in my gym clothes, flexing with a dumbbell. It's for a New Year resolution gift." },
  { label: "Trip memory", text: "I'd like a figurine of us from our holiday photo, with a suitcase and a small beach behind us." },
];

/** The headline in the words people search with ("3d miniature from photo"). */
export function welcomeHeadline(product?: Pick<StudioProduct, "id" | "name" | "bobblehead">): string {
  if (product?.bobblehead) return `${product.name} from your photo`;
  if (!product?.id || product.id === "solo-figurine") return "Your 3D miniature from a photo";
  if (product.id === "couple-figurine") return "Couple 3D miniature from your photo";
  return `${product.name} from your photo`;
}

/**
 * The studio's first screen. Ads send every click here, so it leads with the
 * product and proof (a real photo → design → print), the price, the free
 * preview and the delivery time, then one obvious action: upload. Before
 * 11 Nov 2026 it showed only the tool ("Let's design your figurine"), and many
 * ad visitors left within seconds.
 */
export function Welcome({
  brandName,
  starters,
  product,
  showcase = [],
  facts,
  teamWhatsapp,
  uploading,
  disabled,
  onPhotos,
  onStarter,
}: {
  brandName: string;
  starters: string[];
  product?: StudioProduct;
  showcase?: ShowcaseCard[];
  facts?: WelcomeFacts;
  /** The studio's WhatsApp number: for people who'd rather send their photo there. */
  teamWhatsapp?: string;
  uploading: boolean;
  disabled: boolean;
  onPhotos: (files: File[]) => void;
  onStarter: (text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const take = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    track("studio_photo_chosen", { photos: files.length });
    onPhotos(files.slice(0, 4));
  };

  const chips = [
    facts?.fromInr ? `From ${formatInr(facts.fromInr)}` : null,
    facts?.freeDelivery ? "Delivered free anywhere in India" : null,
    "Free preview · pay only if you love it",
    facts?.delivery ? `Delivered in ${facts.delivery}` : null,
    facts?.city ? `Made in ${facts.city}` : null,
  ].filter((c): c is string => Boolean(c));
  const proof = facts?.proof;
  const steps = proof
    ? [
        proof.photo ? { src: proof.photo, label: "Their photo" } : null,
        proof.design ? { src: proof.design, label: "Free preview" } : null,
        { src: proof.print, label: "Real print" },
      ].filter((s): s is { src: string; label: string } => Boolean(s))
    : [];

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 py-2 text-center sm:gap-6 sm:py-8" data-testid="studio-welcome">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="welcome-file-input"
        onChange={(e) => {
          take(e.currentTarget.files);
          e.currentTarget.value = "";
        }}
      />
      <div className="space-y-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary">
          <Sparkles className="size-3.5" /> {brandName} design studio
        </span>
        <h1 className="text-[1.7rem] leading-tight font-extrabold text-balance sm:text-4xl">{welcomeHeadline(product)}</h1>
        <ul className="flex flex-wrap justify-center gap-1.5" data-testid="welcome-facts">
          {chips.map((c) => (
            <li key={c} className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold">
              {c}
            </li>
          ))}
        </ul>
        {facts?.orderBy && (
          <p className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3 py-1 text-xs font-bold text-foreground" data-testid="welcome-order-by">
            <CalendarClock className="size-3.5" /> {facts.orderBy}
          </p>
        )}
        {product && (
          <p className="mx-auto inline-flex items-center gap-2.5 rounded-full border border-border bg-surface py-1 pr-4 pl-1 text-sm shadow-[var(--shadow-soft)]" data-testid="chosen-product">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.imageUrl} alt="" className="size-8 rounded-full object-cover" />
            ) : (
              <Sparkles className="ml-2 size-4 text-accent" />
            )}
            <span>
              Designing: <span className="font-semibold">{product.name}</span>
            </span>
          </p>
        )}
      </div>

      {steps.length > 0 && (
        // Proof before the ask: a real customer's photo, the design they approved, and the finished print.
        <figure className="w-full" data-testid="welcome-proof">
          <div className="flex items-center justify-center gap-1.5">
            {steps.map((s, i) => (
              <div key={s.src} className="flex min-w-0 items-center gap-1.5">
                <div className="w-[5.25rem] min-w-0 sm:w-28">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.src} alt={`${s.label}: ${proof!.title}`} className="aspect-[4/5] w-full rounded-2xl border border-border bg-white object-cover" loading="eager" />
                  <span className="mt-1 block text-[11px] font-semibold text-muted-foreground">{s.label}</span>
                </div>
                {i < steps.length - 1 && <ArrowRight className="mb-5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
              </div>
            ))}
          </div>
        </figure>
      )}

      <Tilt className="w-full rounded-[2rem]" max={5}>
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => {
            track("studio_upload_tap");
            input.current?.click();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            take(e.dataTransfer.files);
          }}
          className={cn(
            // Sideways on phones so it fits above the chat box on the first screen; stacked on bigger screens.
            "group flex w-full items-center gap-4 rounded-[2rem] border-2 border-dashed bg-surface px-5 py-4 text-left transition disabled:opacity-60 sm:flex-col sm:gap-2 sm:px-6 sm:py-6 sm:text-center",
            dragging ? "border-primary bg-primary-soft" : "border-primary/30 hover:border-primary hover:bg-primary-soft/50",
          )}
        >
          <span className="flex size-14 shrink-0 items-center justify-center rounded-3xl bg-primary text-primary-foreground shadow-[0_10px_24px_-10px_rgb(17_18_20/0.7)] transition group-hover:scale-105">
            {uploading ? <Spinner className="size-6" /> : <ImagePlus className="size-6" />}
          </span>
          <span className="min-w-0">
            <span className="block text-lg font-bold">{uploading ? "Uploading…" : "Upload a photo"}</span>
            <span className="block text-sm text-muted-foreground">You, your people or your pet · free preview in about 2 min</span>
          </span>
        </button>
      </Tilt>

      {teamWhatsapp && (
        // Owner, 5 Nov 2026: customers who don't want to upload here can go straight to WhatsApp.
        <div className="-mt-2 flex w-full flex-col items-center gap-1.5" data-testid="welcome-whatsapp">
          <span className="text-xs font-medium text-muted-foreground">or</span>
          <a
            href={waLink(teamWhatsapp, `Hi! I'd like a custom 3D figurine${product ? ` (${product.name})` : ""}. I'll send my photo here.`)}
            target="_blank"
            rel="noopener noreferrer"
            // May wrap: kept on one line it pushed the whole first screen past the edge of 360–390 px phones (9 Nov 2026).
            className={cn(buttonClass("whatsapp", "lg"), "h-auto min-h-13 w-full px-4 py-2.5 text-center leading-snug whitespace-normal")}
          >
            <MessageCircle /> Send your photo on WhatsApp instead
          </a>
        </div>
      )}

      {showcase.length > 0 && (
        // What you get and what it costs (owner, 4 Nov 2026). Tapping one picks it.
        <div className="grid w-full grid-cols-2 gap-2 text-left" data-testid="studio-showcase">
          {showcase.map((p) => {
            const chosen = product?.id === p.id;
            return (
              <a
                key={p.id}
                href={`/studio?product=${p.id}`}
                aria-current={chosen ? "true" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-2xl border bg-surface p-2 shadow-[var(--shadow-soft)] transition",
                  chosen ? "border-primary ring-2 ring-primary/25" : "border-border hover:border-primary",
                )}
              >
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted">
                    <Sparkles className="size-5 text-accent" />
                  </span>
                )}
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-bold">{p.name}</span>
                  {p.fromInr && <span className="text-xs text-muted-foreground">from {formatInr(p.fromInr)}</span>}
                </span>
              </a>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {facts?.quickStarts && !product &&
          QUICK_STARTS.map((q) => (
            <button
              key={q.label}
              type="button"
              disabled={disabled || uploading}
              data-testid="studio-quick-start"
              onClick={() => {
                track("studio_starter_tap", { quickStart: q.label });
                onStarter(q.text);
              }}
              className="rounded-full border border-gold/60 bg-gold/15 px-4 py-2 text-sm font-semibold transition hover:border-primary hover:text-primary disabled:opacity-50"
            >
              {q.label}
            </button>
          ))}
        {starters.map((s) => (
          <button
            key={s}
            type="button"
            disabled={disabled || uploading}
            onClick={() => {
              track("studio_starter_tap");
              onStarter(s);
            }}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium transition hover:border-primary hover:text-primary disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
