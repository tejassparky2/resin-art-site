"use client";

import { useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { sizedSrc } from "@/lib/img";
import { MAX_PHOTOS } from "@/lib/order-photos";
import { downscaleImage } from "@/lib/downscale";
import { cn } from "@/lib/utils";

async function uploadOrderPhoto(file: File): Promise<string> {
  const { blob, mediaType } = await downscaleImage(file);
  const fd = new FormData();
  fd.append("file", new File([blob], file.name || "photo.jpg", { type: mediaType }));
  const res = await fetch("/api/photos", { method: "POST", body: fd });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "Upload failed. Please try again, or send it on WhatsApp after ordering.");
  return data.url;
}

/**
 * The customer's photos for one piece: uploaded straight away, shown as
 * thumbnails. Optional — they can also send photos on WhatsApp later.
 */
export function OrderPhotos({
  photos,
  onAdd,
  onRemove,
  compact,
  onBusy,
  testId = "order-photos",
}: {
  photos: string[];
  onAdd: (url: string) => void;
  onRemove: (url: string) => void;
  compact?: boolean;
  /** Told when uploads start/finish (e.g. to hold Add to cart until the photo is in). */
  onBusy?: (busy: boolean) => void;
  testId?: string;
}) {
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const full = photos.length >= MAX_PHOTOS;

  const add = async (files: File[]) => {
    setError("");
    const room = MAX_PHOTOS - photos.length;
    const batch = files.slice(0, room);
    setBusy(batch.length);
    onBusy?.(true);
    for (const file of batch) {
      try {
        onAdd(await uploadOrderPhoto(file));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setBusy((n) => n - 1);
      }
    }
    onBusy?.(false);
  };

  return (
    <div data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((url, i) => (
          <span key={url} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sizedSrc(url, 160)} alt={`Your photo ${i + 1}`} className={cn("rounded-xl border border-border object-cover", compact ? "size-12" : "size-16")} />
            <button
              type="button"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => onRemove(url)}
              className="absolute -top-1.5 -right-1.5 rounded-full bg-foreground p-0.5 text-background shadow"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        {busy > 0 &&
          Array.from({ length: busy }, (_, i) => (
            <span key={i} className={cn("flex items-center justify-center rounded-xl border border-dashed border-border bg-muted", compact ? "size-12" : "size-16")}>
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            </span>
          ))}
        {!full && (
          <label
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface font-semibold transition hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40",
              compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm",
            )}
          >
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label={photos.length ? "Add another photo" : "Upload your photo"}
              onChange={(e) => {
                const files = [...(e.currentTarget.files ?? [])];
                e.currentTarget.value = "";
                void add(files);
              }}
            />
            <Camera className="size-4" /> {photos.length ? "Add another" : "Upload your photo"}
          </label>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
}
