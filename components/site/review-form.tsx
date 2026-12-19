"use client";

import { useId, useState } from "react";
import { Camera, Check, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Spinner, Textarea } from "@/components/ui/primitives";
import { downscaleImage } from "@/lib/downscale";
import { cn } from "@/lib/utils";

const LABELS = ["", "Poor", "Okay", "Good", "Great", "Loved it!"];

/** Write a review. It's published only after the owner approves it. */
export function ReviewForm({ productId, orderId, defaultName = "", title = "Write a review", sparky = false }: {
  productId?: string;
  sparky?: boolean;
  orderId?: string;
  defaultName?: string;
  title?: string;
}) {
  const uid = useId();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [name, setName] = useState(defaultName);
  const [city, setCity] = useState("");
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const pickPhoto = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const { blob } = await downscaleImage(file, 1600);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    if (!rating) {
      setError("Please choose a star rating.");
      return;
    }
    setSending(true);
    setError("");
    const fd = new FormData();
    fd.set("rating", String(rating));
    fd.set("name", name);
    fd.set("city", city);
    fd.set("body", body);
    fd.set("website", String(new FormData(e.currentTarget).get("website") ?? ""));
    if (productId) fd.set("productId", productId);
    if (orderId) fd.set("orderId", orderId);
    if (photo) fd.set("photo", photo.blob, "review.jpg");
    try {
      const res = await fetch("/api/reviews", { method: "POST", body: fd });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error ?? "Couldn't send your review. Please try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Couldn't reach us. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="y3d-rise rounded-3xl bg-mint-soft p-6 text-center" role="status" data-testid="review-thanks">
        <p className="text-lg font-semibold">Thank you for your review! 💛</p>
        <p className="mt-1 text-sm text-muted-foreground">It will appear on the site after a quick check by our team.</p>
      </div>
    );
  }

  const shown = hover || rating;
  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)] sm:p-6" aria-label={title}>
      <p className="text-lg font-semibold">{title}</p>
      <fieldset>
        <legend className="text-sm font-semibold">Your rating</legend>
        <div className="mt-1.5 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              aria-pressed={rating === n}
              onMouseEnter={() => setHover(n)}
              onClick={() => setRating(n)}
              className="rounded-md p-0.5 transition-transform hover:scale-110 active:scale-95"
            >
              <Star className={cn("size-8 transition-colors", n <= shown ? "fill-gold text-gold" : "text-border")} />
            </button>
          ))}
          <span className="ml-2 text-sm font-medium text-muted-foreground" aria-live="polite">{LABELS[shown]}</span>
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor={`${uid}-body`} className="text-sm font-semibold">Your review</label>
        <Textarea
          id={`${uid}-body`}
          value={body}
          required
          minLength={10}
          maxLength={1500}
          rows={4}
          placeholder="How did your figurine turn out? How was the experience?"
          onChange={(e) => {
            const v = e.currentTarget.value;
            setBody(v);
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-name`} className="text-sm font-semibold">Your name</label>
          <Input
            id={`${uid}-name`}
            value={name}
            required
            minLength={2}
            maxLength={60}
            autoComplete="name"
            onChange={(e) => {
              const v = e.currentTarget.value;
              setName(v);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-city`} className="text-sm font-semibold">
            City <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id={`${uid}-city`}
            value={city}
            maxLength={40}
            autoComplete="address-level2"
            onChange={(e) => {
              const v = e.currentTarget.value;
              setCity(v);
            }}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        {photo ? (
          <span className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt="Your photo" className="size-16 rounded-2xl border border-border object-cover" />
            <button type="button" aria-label="Remove photo" onClick={() => setPhoto(null)} className="absolute -top-2 -right-2 rounded-full bg-foreground p-1 text-background">
              <X className="size-3" />
            </button>
          </span>
        ) : (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-dashed border-border px-4 py-2 text-sm font-semibold hover:bg-muted">
            <Camera className="size-4" /> Add a photo <span className="font-normal text-muted-foreground">(optional)</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickPhoto(e.currentTarget.files?.[0])} />
          </label>
        )}
      </div>
      {/* spam trap: people never see or fill this */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={sending} className="w-full sm:w-auto">
        {sending ? <Spinner className="size-4" /> : <Check />} Send review
      </Button>
      <p className="text-xs text-muted-foreground">
        {sparky ? "We read every review before it goes live, and we publish your words as you wrote them." : "Reviews appear after a quick check by our team. We never edit what you write."}
      </p>
    </form>
  );
}
