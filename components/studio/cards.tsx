"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Box, Check, ExternalLink, ImageIcon, MessageCircle, Star, X } from "lucide-react";
import { MiniPrint } from "@/components/site/print-stage";
import { track } from "@/components/site/analytics";
import { BasePreview } from "@/components/studio/base-preview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge, Input, PhoneInput, Spinner } from "@/components/ui/primitives";
import { cn, formatInr, formatPhone, normalizePhone, withInches } from "@/lib/utils";
import { responsive, sizedSrc } from "@/lib/img";
import { checkAddress, EMPTY_ADDRESS, INDIAN_STATES, type DeliveryAddress } from "@/lib/address";

/** Image that opens a full-size lightbox. */
export function ZoomableImage({ src, alt, className, triggerClassName, sizes, priority }: {
  src: string;
  alt: string;
  className?: string;
  triggerClassName?: string;
  /** Responsive `sizes` for stored images (enables the resized srcset). */
  sizes?: string;
  /** The page's main image: load first (Largest Contentful Paint). */
  priority?: boolean;
}) {
  const img = sizes ? responsive(src, sizes, 720, 1280) : { src };
  return (
    <Dialog>
      <DialogTrigger className={cn("block cursor-zoom-in", triggerClassName)} aria-label={`Enlarge ${alt}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...img} alt={alt} className={className} {...(priority ? { fetchPriority: "high" as const, loading: "eager" as const } : { loading: "lazy" as const })} />
      </DialogTrigger>
      <DialogContent showClose={false} aria-describedby={undefined} className="w-auto max-w-[calc(100vw-2rem)] bg-transparent p-0 shadow-none">
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sizedSrc(src, 1600)} alt={alt} className="max-h-[85vh] max-w-[calc(100vw-2rem)] rounded-3xl bg-white object-contain" />
          <DialogClose className="absolute top-3 right-3 rounded-full bg-black/55 p-2 text-white hover:bg-black/75" aria-label="Close">
            <X className="size-4" />
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Render ↔ "on the base" switch. Purely local; costs nothing. */
function PreviewToggle({ url, alt, defaultBase = false }: { url: string; alt: string; defaultBase?: boolean }) {
  const [onBase, setOnBase] = useState(defaultBase);
  return (
    <div className="relative">
      <div key={onBase ? "base" : "design"} className="y3d-flip">
        {onBase ? (
          <BasePreview imageUrl={url} />
        ) : (
          <ZoomableImage src={url} alt={alt} triggerClassName="w-full" className="aspect-square w-full bg-white object-contain" />
        )}
      </div>
      <button
        type="button"
        aria-pressed={onBase}
        onClick={() => setOnBase((v) => !v)}
        aria-label={onBase ? "Design only" : "See on base"}
        className="absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold shadow-sm transition hover:bg-surface sm:right-2.5 sm:bottom-2.5 sm:px-3"
      >
        {onBase ? <ImageIcon className="size-3.5" /> : <Box className="size-3.5" />}
        <span>{onBase ? "Design only" : "See on base"}</span>
      </button>
    </div>
  );
}

const cardClass = "overflow-hidden rounded-3xl border border-border bg-surface shadow-[var(--shadow-soft)] animate-pop";

export function WorkingCard({ label }: { label: string }) {
  return (
    <div className={cn(cardClass, "w-[min(20rem,calc(100vw-5rem))]")} role="status">
      <div className="relative flex aspect-square flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#1b1c1f] to-[#2b2c30] p-6 text-center text-primary-foreground">
        <MiniPrint className="size-28" />
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-primary-foreground/65">Your design is saved, so you can keep this tab open or come back later.</p>
      </div>
    </div>
  );
}

export function ErrorCard({ message }: { message: string }) {
  return (
    <div className="w-[min(20rem,calc(100vw-5rem))] rounded-2xl border border-destructive/30 bg-[#fdf1f1] p-4 text-sm text-destructive">
      {message}
    </div>
  );
}

export function PreviewOptions({ urls, labels, descriptions, recommendedIndex, arrivesLabel, whatsappUrl, disabled, onChoose }: {
  urls: string[];
  labels?: string[];
  descriptions?: string[];
  recommendedIndex?: number;
  /** Exact arrival window ("Order today → arrives ..."). */
  arrivesLabel?: string | null;
  /** Pre-filled WhatsApp link with the design URL so customers can ask questions right away. */
  whatsappUrl?: string;
  disabled?: boolean;
  onChoose: (index: number) => void;
}) {
  return (
    <div className="w-[min(34rem,calc(100vw-5rem))] space-y-2.5" data-testid="preview-options">
      {/* Owner (15 Dec 2026): one big, clear preview per row, not small side by side. */}
      <div className="grid grid-cols-1 gap-3">
        {urls.map((url, i) => {
          const label = labels?.[i] ?? `Option ${i + 1}`;
          return (
            <div key={url + i} className={cn(cardClass, "y3d-deal flex min-w-0 flex-col")} style={{ animationDelay: `${i * 160}ms` }}>
              <div className="relative">
                <PreviewToggle url={url} alt={`${label} preview`} />
                {recommendedIndex === i && (
                  <Badge tone="sun" className="absolute top-2.5 left-2.5 shadow-sm">
                    <Star className="fill-current" /> Recommended
                  </Badge>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex-1">
                  <p className="text-base font-bold">{label}</p>
                  {descriptions?.[i] && <p className="text-sm leading-snug text-muted-foreground">{descriptions[i]}</p>}
                </div>
                <Button className="w-full" disabled={disabled} aria-label={`Choose ${label}`} onClick={() => onChoose(i)}>
                  Choose {label}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      {(arrivesLabel || whatsappUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-3.5 py-2.5 text-xs text-muted-foreground shadow-[var(--shadow-soft)]" data-testid="preview-trust">
          <div className="space-y-0.5">
            {arrivesLabel && <p className="font-semibold text-foreground">Order today → arrives {arrivesLabel} · Free India delivery</p>}
            <p>Approve before printing · Finished print photos sent before dispatch</p>
          </div>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="preview-whatsapp"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-mint-soft px-3 font-semibold text-[#0b7a5b] hover:brightness-95"
            >
              <MessageCircle className="size-3.5" /> Save / ask on WhatsApp
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function DesignCard({ url, disabled, whatsappUrl, onKeep, onRevise }: {
  url: string;
  disabled?: boolean;
  /** Pre-filled WhatsApp link with the design URL — the customer messages first, which opens a free reply window. */
  whatsappUrl?: string;
  onKeep: () => void;
  onRevise: () => void;
}) {
  return (
    <div className={cn(cardClass, "y3d-deal w-[min(20rem,calc(100vw-5rem))]")} data-testid="design-card">
      <PreviewToggle url={url} alt="Your design" defaultBase />
      <div className="grid grid-cols-2 gap-2 p-3">
        <Button size="sm" disabled={disabled} onClick={onKeep}>
          <Check /> Love it
        </Button>
        <Button size="sm" variant="outline" disabled={disabled} onClick={onRevise}>
          Tweak it
        </Button>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="design-whatsapp"
            className="col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-mint-soft text-sm font-semibold text-[#0b7a5b] hover:brightness-95"
          >
            <MessageCircle className="size-4" /> Send my preview to WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

export function QuickReplies({ question, options, chosen, answered, disabled, onChoose }: {
  question: string;
  options: string[];
  chosen?: string;
  answered: boolean;
  disabled: boolean;
  onChoose: (option: string) => void;
}) {
  return (
    <div className="space-y-2.5">
      <p>{question}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const isChosen = answered && chosen === opt;
          return (
            <button
              key={opt}
              type="button"
              disabled={disabled || answered}
              onClick={() => onChoose(opt)}
              className={cn(
                "rounded-full border px-4 py-2 text-left text-sm font-semibold transition",
                isChosen
                  ? "border-primary bg-primary text-white"
                  : "border-primary/30 bg-surface text-primary hover:border-primary hover:bg-primary-soft",
                answered && !isChosen && "opacity-40",
                "disabled:cursor-default",
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Size = { id: string; label: string; priceInr: number | null };

export type PlaceOrderChoice = {
  sizeId: string;
  sizeLabel: string;
  baseText: string;
  whatsapp: string;
  name: string;
  address: DeliveryAddress;
};

export function OrderCard({
  imageUrl,
  productName,
  sizes,
  recommendedSizeIds,
  defaultSizeId,
  sizeRule,
  arrivesLabel,
  initialBaseText,
  initialWhatsapp,
  initialName,
  initialAddress,
  disabled,
  onPlaceOrder,
}: {
  imageUrl: string;
  productName: string;
  sizes: Size[];
  /** Sizes marked "Recommended" (semi-realistic full body: 18 and 20 cm). */
  recommendedSizeIds?: string[];
  /** The size the card starts on (semi-realistic full body: 18 cm). */
  defaultSizeId?: string;
  /** One line of size advice under the sizes. */
  sizeRule?: string;
  arrivesLabel?: string | null;
  initialBaseText?: string;
  initialWhatsapp?: string;
  initialName?: string;
  /** The address saved on this chat by an earlier order card. */
  initialAddress?: DeliveryAddress | null;
  disabled?: boolean;
  onPlaceOrder: (choice: PlaceOrderChoice) => Promise<void> | void;
}) {
  // Several order cards can be on screen (a fresh one after each change),
  // so every field id must be unique per card.
  const uid = useId();
  // Owner (15 Dec 2026): the card opens on 15 cm (Standard), not 13 cm; full-body cards keep their own default (18 cm).
  const [sizeId, setSizeId] = useState(
    sizes.find((s) => s.id === defaultSizeId)?.id ?? sizes.find((s) => s.priceInr && /\b15\s?cm\b/i.test(s.label))?.id ?? sizes[0]?.id ?? "",
  );
  const [baseText, setBaseText] = useState(initialBaseText ?? "");
  const [whatsapp, setWhatsapp] = useState(initialWhatsapp ?? "");
  const [name, setName] = useState(initialName ?? "");
  // Studio orders need a delivery address (owner, 11 Nov 2026).
  const [address, setAddress] = useState<DeliveryAddress>(initialAddress ?? EMPTY_ADDRESS);
  const [placing, setPlacing] = useState(false);
  const size = sizes.find((s) => s.id === sizeId);
  const phone = normalizePhone(whatsapp);
  const delivery = checkAddress(address);
  const nameOk = name.trim().length >= 2;
  const started = [address.line1, address.line2, address.city, address.state, address.pincode].some((v) => v.trim());
  const missing = !nameOk ? "Add your name for the delivery." : !started ? "Add your delivery address to place the order." : delivery.problem;
  const addressField = (key: keyof DeliveryAddress) => ({
    id: `${uid}-order-${key}`,
    value: address[key] ?? "",
    disabled,
    onChange: (e: { currentTarget: { value: string } }) => {
      const value = e.currentTarget.value;
      setAddress((a) => ({ ...a, [key]: value }));
    },
  });

  const submit = async () => {
    if (!size || !phone || missing || placing) return;
    setPlacing(true);
    try {
      await onPlaceOrder({ sizeId: size.id, sizeLabel: size.label, baseText: baseText.trim(), whatsapp: phone, name: name.trim(), address: delivery.address });
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className={cn(cardClass, "y3d-rise w-[min(24rem,calc(100vw-5rem))]")} data-testid="order-card">
      <BasePreview imageUrl={imageUrl} baseText={baseText} />
      <div className="space-y-5 p-5">
        <div>
          <p className="text-lg font-bold">{productName}</p>
          <p className="text-xs text-muted-foreground">The preview updates as you type your base text.</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Size</legend>
          <div className={cn("grid gap-2", sizes.length === 2 || sizes.length === 4 ? "grid-cols-2" : "grid-cols-3")}>
            {sizes.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
                aria-pressed={s.id === sizeId}
                aria-label={`${s.label}, ${s.priceInr ? formatInr(s.priceInr) : "quote"}`}
                onClick={() => setSizeId(s.id)}
                className={cn(
                  "rounded-2xl border px-2 py-2.5 text-center transition disabled:opacity-60",
                  s.id === sizeId ? "border-primary bg-primary-soft ring-2 ring-primary/40" : "border-border hover:bg-muted",
                )}
              >
                <span className="block text-xs leading-tight font-semibold">{withInches(s.label.split(" · ")[0])}</span>
                {s.label.includes(" · ") && (
                  <span className="block text-[11px] leading-tight text-muted-foreground">{withInches(s.label.split(" · ").slice(1).join(" · "))}</span>
                )}
                <span className="mt-1 block text-sm font-bold">{s.priceInr ? formatInr(s.priceInr) : "Quote"}</span>
                {recommendedSizeIds?.includes(s.id) && (
                  <span className="mt-1 block text-[10px] font-semibold tracking-wide text-primary uppercase" data-testid="size-recommended">
                    Recommended
                  </span>
                )}
              </button>
            ))}
          </div>
          {sizeRule && <p className="text-xs text-muted-foreground">{sizeRule}</p>}
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor={`${uid}-order-base-text`} className="text-sm font-semibold">
            Text on the base <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input id={`${uid}-order-base-text`} value={baseText} maxLength={40} disabled={disabled} placeholder="e.g. Happy Anniversary!" onChange={(e) => setBaseText(e.currentTarget.value)} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-order-name`} className="text-sm font-semibold">Your name</label>
            <Input id={`${uid}-order-name`} value={name} maxLength={60} disabled={disabled} autoComplete="name" onChange={(e) => setName(e.currentTarget.value)} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-order-whatsapp`} className="text-sm font-semibold">WhatsApp</label>
            <PhoneInput id={`${uid}-order-whatsapp`} value={whatsapp} disabled={disabled} onChange={(e) => setWhatsapp(e.currentTarget.value)} />
          </div>
        </div>

        <fieldset className="space-y-3" data-testid="order-address">
          <legend className="mb-2 text-sm font-semibold">Delivery address</legend>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-order-line1`} className="text-sm font-semibold">House / flat, street</label>
            <Input {...addressField("line1")} maxLength={160} autoComplete="address-line1" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-order-line2`} className="text-sm font-semibold">
              Area, landmark <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input {...addressField("line2")} maxLength={160} autoComplete="address-line2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor={`${uid}-order-city`} className="text-sm font-semibold">City</label>
              <Input {...addressField("city")} maxLength={60} autoComplete="address-level2" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${uid}-order-pincode`} className="text-sm font-semibold">PIN code</label>
              <Input {...addressField("pincode")} maxLength={6} inputMode="numeric" autoComplete="postal-code" />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-order-state`} className="text-sm font-semibold">State</label>
            <select
              {...addressField("state")}
              autoComplete="address-level1"
              className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-[15px] outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60"
            >
              <option value="">Choose your state</option>
              {INDIAN_STATES.map((st) => <option key={st}>{st}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-order-email`} className="text-sm font-semibold">
              Email <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input {...addressField("email")} type="email" maxLength={120} inputMode="email" autoComplete="email" placeholder="you@example.com" />
            <p className="text-xs text-muted-foreground">Google may email you once after delivery to ask how it went.</p>
          </div>
        </fieldset>

        <p className="rounded-2xl bg-muted px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
          Your design is a concept preview. When we prepare it for printing, very fine details and patterns are simplified and the pose may be adjusted slightly so it stands steady. We keep the likeness as close to the preview as we can.
        </p>

        {arrivesLabel && (
          <p className="rounded-2xl bg-mint-soft px-3.5 py-2.5 text-xs font-medium text-[#0b5e43]" data-testid="order-card-arrives">
            Order today → arrives <span className="font-bold">{arrivesLabel}</span> · Free India delivery · Finished photos sent before dispatch.
          </p>
        )}

        <div className="flex items-baseline justify-between">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="text-2xl font-extrabold">{size?.priceInr ? formatInr(size.priceInr) : "We'll quote you"}</span>
        </div>

        <Button className="w-full" size="lg" disabled={disabled || !phone || !size || Boolean(missing) || placing} onClick={submit}>
          {placing ? <Spinner className="size-4" /> : null}
          Place order
        </Button>
        {!phone && whatsapp.length > 0 ? (
          <p className="text-center text-xs text-destructive">Enter a valid 10-digit WhatsApp number.</p>
        ) : missing && !disabled ? (
          <p className="text-center text-xs text-muted-foreground" data-testid="order-missing">{missing}</p>
        ) : null}
      </div>
    </div>
  );
}

export function OrderPlacedCard({ imageUrl, orderNumber, productName, sizeLabel, baseText, priceInr, whatsapp, paymentUrl, orderUrl, teamWhatsappUrl }: {
  orderNumber?: string;
  imageUrl?: string;
  productName?: string;
  sizeLabel?: string;
  baseText?: string;
  priceInr?: number | null;
  whatsapp?: string;
  paymentUrl?: string | null;
  orderUrl?: string;
  teamWhatsappUrl?: string | null;
}) {
  return (
    <div className={cn(cardClass, "w-[min(22rem,calc(100vw-5rem))]")} data-testid="order-placed">
      <div className="flex items-center gap-3 bg-mint-soft p-4">
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="size-16 rounded-2xl border border-border bg-white object-contain" />
        )}
        <div>
          <p className="font-bold">Order received 🎉{orderNumber && <span className="ml-1.5 font-mono text-sm">{orderNumber}</span>}</p>
          <p className="text-xs text-muted-foreground">
            {productName} · {sizeLabel && withInches(sizeLabel)}
            {baseText ? ` · “${baseText}”` : ""}
          </p>
        </div>
      </div>
      <div className="space-y-3 p-4 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Total</span>
          <span className="font-bold">{priceInr ? formatInr(priceInr) : "Quote to follow"}</span>
        </div>
        {paymentUrl ? (
          <>
            <Button asChild className="w-full">
              <a href={paymentUrl} target="_blank" rel="noopener noreferrer" onClick={() => track("pay_link_open")}>
                Pay securely{priceInr ? ` · ${formatInr(priceInr)}` : ""} <ExternalLink />
              </a>
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              or we&apos;ll confirm with you on WhatsApp{whatsapp ? ` (${formatPhone(whatsapp)})` : ""}.
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">
            We&apos;ll WhatsApp you{whatsapp ? ` at ${formatPhone(whatsapp)}` : ""} to confirm the details and payment.
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          {orderUrl && (
            <Button asChild variant="outline" size="sm">
              <Link href={orderUrl}>View order</Link>
            </Button>
          )}
          {teamWhatsappUrl && (
            <Button asChild variant="whatsapp" size="sm">
              <a href={teamWhatsappUrl} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> WhatsApp us
              </a>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function HandoffCard({ whatsappUrl, email, savedWhatsapp, onSaveContact }: {
  whatsappUrl?: string | null;
  email?: string | null;
  /** The number we already have for this design, if any. */
  savedWhatsapp?: string;
  /** Leave a number so the team can message them (absent on a shared, read-only design). */
  onSaveContact?: (phone: string) => Promise<void>;
}) {
  const uid = useId();
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = normalizePhone(phone);
  const save = async () => {
    if (!valid || !onSaveContact) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveContact(phone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your number.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className={cn(cardClass, "w-[min(20rem,calc(100vw-5rem))] space-y-3 p-4")} data-testid="handoff-card">
      <p className="font-bold">Our team has your design 💬</p>
      <p className="text-sm text-muted-foreground">
        We&apos;ve shared this chat with a real person who&apos;ll get back to you.
        {whatsappUrl ? " Want to talk now?" : ""}
      </p>
      {savedWhatsapp ? (
        <p className="flex items-center gap-1.5 text-sm font-medium text-mint" data-testid="handoff-contact-saved">
          <Check className="size-4" /> We&apos;ll message you on {formatPhone(savedWhatsapp)}
        </p>
      ) : onSaveContact ? (
        <form
          className="space-y-2 rounded-2xl bg-muted p-3"
          data-testid="handoff-contact"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label htmlFor={`${uid}-handoff-whatsapp`} className="text-sm font-semibold">
            Your WhatsApp number, so we can reply
          </label>
          <PhoneInput id={`${uid}-handoff-whatsapp`} value={phone} disabled={saving} onChange={(e) => setPhone(e.currentTarget.value)} />
          <Button type="submit" size="sm" className="w-full" disabled={!valid || saving}>
            {saving && <Spinner className="size-4" />} Send to our team
          </Button>
          {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
        </form>
      ) : null}
      {whatsappUrl && (
        <Button asChild variant="whatsapp" className="w-full">
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <MessageCircle /> Chat on WhatsApp
          </a>
        </Button>
      )}
      {!whatsappUrl && email && (
        <Button asChild variant="outline" className="w-full">
          <a href={`mailto:${email}`}>Email {email}</a>
        </Button>
      )}
    </div>
  );
}

export function UploadedThumb({ url }: { url: string }) {
  return (
    <ZoomableImage src={url} alt="Your photo" triggerClassName="w-fit" className="max-h-44 w-40 rounded-2xl border border-white/40 object-cover" />
  );
}

/** An image the team sent in the chat (a reference render): bigger, tap to zoom. */
export function TeamImage({ url }: { url: string }) {
  return (
    <ZoomableImage src={url} alt="Image from the team" triggerClassName="w-fit" className="max-h-96 w-64 rounded-2xl border-2 border-primary/40 bg-white object-contain" />
  );
}
