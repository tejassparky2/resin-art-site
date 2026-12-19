"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Spinner } from "@/components/ui/primitives";
import { savePendingPhoto } from "@/lib/pending-photo";
import { cn } from "@/lib/utils";

/**
 * Product page → studio with the customer's photo already chosen (owner,
 * 4 Nov 2026: "so customer knows this is customizable").
 */
export function UploadToStudio({ productId, style, className, sparky = false }: { productId: string; style?: string; className?: string; sparky?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // /studio is a route handler that redirects to a fresh design, so this is a full page load on purpose.
  const target = style
    ? `/studio?product=${encodeURIComponent(productId)}&style=${encodeURIComponent(style)}`
    : `/studio?product=${encodeURIComponent(productId)}`;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  const go = () => window.location.assign(target);

  return (
    <div className={cn("rounded-2xl border border-primary/20 bg-primary-soft/60 p-4", className)} data-testid="upload-to-studio">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="upload-to-studio-input"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!file?.type.startsWith("image/")) return;
          setBusy(true);
          await savePendingPhoto(file);
          go();
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={cn(buttonClass("primary", "lg"), "w-full")}>
        {busy ? <Spinner className="size-5" /> : <Camera />} {busy ? "Opening the studio…" : sparky ? "Start with your photo" : "Upload your photo"}
      </button>
      <p className="mt-2 text-center text-sm text-muted-foreground">
        {sparky ? (
          <>Your piece is made from <b className="text-foreground">your</b> photo. Preview it free in a couple of minutes, then decide.</>
        ) : (
          <>Made from <b className="text-foreground">your</b> photo. See a free 3D preview in about 2 minutes, before you pay.</>
        )}
      </p>
    </div>
  );
}
