"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Trash2 } from "lucide-react";
import { Spinner } from "@/components/ui/primitives";
import { downscaleImage } from "@/lib/downscale";
import { cn } from "@/lib/utils";

/** Downscales in the browser and uploads to /api/admin/upload; returns the file URL. */
async function uploadAdminImage(file: File, isPrivate = false): Promise<string> {
  const { blob, mediaType } = await downscaleImage(file, 1800, 0.88);
  const fd = new FormData();
  fd.append("file", new File([blob], file.name, { type: mediaType }));
  if (isPrivate) fd.append("private", "1");
  const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "Upload failed");
  return data.url;
}

/**
 * Photo picker for admin forms: downscales in the browser, uploads to
 * /api/admin/upload, and keeps the resulting URL in a hidden input.
 */
export function ImageField({
  name,
  defaultValue,
  label = "Photo",
  aspect = "aspect-[4/3]",
  onUploaded,
  onBusy,
  isPrivate,
}: {
  name: string;
  defaultValue?: string | null;
  label?: string;
  aspect?: string;
  onUploaded?: (url: string) => void;
  /** Told when an upload starts and finishes, so a form can hold its button. */
  onBusy?: (busy: boolean) => void;
  /** A customer's own picture: stored privately (noindex) and shown whole, not cropped. */
  isPrivate?: boolean;
}) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    onBusy?.(true);
    setError(null);
    try {
      const uploaded = await uploadAdminImage(file, isPrivate);
      setUrl(uploaded);
      onUploaded?.(uploaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };

  return (
    <div className="space-y-2">
      <span className="text-sm font-semibold">{label}</span>
      <input type="hidden" name={name} value={url} />
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        data-testid={`${name}-file`}
        onChange={(e) => {
          void pick(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      <div className={cn("relative overflow-hidden rounded-2xl border border-dashed border-border bg-muted", aspect)}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className={cn("size-full", isPrivate ? "object-contain" : "object-cover")} />
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="flex size-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            {busy ? <Spinner /> : <ImagePlus className="size-7" />}
            {busy ? "Uploading…" : "Upload photo"}
          </button>
        )}
        {url && (
          <div className="absolute right-2 bottom-2 flex gap-2">
            <button type="button" onClick={() => input.current?.click()} className="rounded-full bg-surface/95 px-3 py-1.5 text-xs font-semibold shadow">
              {busy ? "Uploading…" : "Replace"}
            </button>
            <button type="button" aria-label="Remove photo" onClick={() => setUrl("")} className="rounded-full bg-surface/95 p-1.5 text-destructive shadow">
              <Trash2 className="size-4" />
            </button>
          </div>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

/**
 * Several photos (e.g. a product's extra angles): add many at once, reorder
 * with the arrows, remove. Each URL is posted as a hidden `name` input.
 */
export function ImagesField({ name, defaultValue = [], label = "More photos", max = 12 }: { name: string; defaultValue?: string[]; label?: string; max?: number }) {
  const [urls, setUrls] = useState(defaultValue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const add = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of files.slice(0, max - urls.length)) {
        const uploaded = await uploadAdminImage(file);
        setUrls((u) => [...u, uploaded]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };
  const move = (i: number, by: number) =>
    setUrls((u) => {
      const next = [...u];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  return (
    <div className="space-y-2" data-testid={`${name}-field`}>
      <span className="text-sm font-semibold">{label}</span>
      {urls.map((u) => (
        <input key={u} type="hidden" name={name} value={u} />
      ))}
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        data-testid={`${name}-file`}
        onChange={(e) => {
          void add([...(e.currentTarget.files ?? [])]);
          e.currentTarget.value = "";
        }}
      />
      <div className="grid grid-cols-3 gap-2">
        {urls.map((u, i) => (
          <div key={u} className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={`Photo ${i + 2}`} className="size-full object-cover" />
            <div className="absolute inset-x-1 bottom-1 flex justify-between">
              <span className="flex gap-1">
                {i > 0 && (
                  <button type="button" aria-label="Move earlier" onClick={() => move(i, -1)} className="rounded-full bg-surface/95 p-1 shadow">
                    <ChevronLeft className="size-3.5" />
                  </button>
                )}
                {i < urls.length - 1 && (
                  <button type="button" aria-label="Move later" onClick={() => move(i, 1)} className="rounded-full bg-surface/95 p-1 shadow">
                    <ChevronRight className="size-3.5" />
                  </button>
                )}
              </span>
              <button type="button" aria-label={`Remove photo ${i + 2}`} onClick={() => setUrls((x) => x.filter((y) => y !== u))} className="rounded-full bg-surface/95 p-1 text-destructive shadow">
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </div>
        ))}
        {urls.length < max && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-muted text-xs text-muted-foreground hover:text-foreground"
          >
            {busy ? <Spinner /> : <ImagePlus className="size-5" />}
            {busy ? "Uploading…" : "Add photos"}
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Shown after the main photo, in this order. Different angles, close-ups and the base work well.</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
