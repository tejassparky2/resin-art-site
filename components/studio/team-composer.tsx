"use client";

import { useEffect, useRef, useState } from "react";
import type { UIMessage } from "ai";
import { ImagePlus, Send, ShoppingBag, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, Spinner, Textarea } from "@/components/ui/primitives";
import { downscaleImage } from "@/lib/downscale";
import { TEAM_MAX_IMAGES } from "@/lib/team-chat";

/**
 * Admin, viewing a customer's design chat: write to them right here (owner,
 * 4 Nov 2026). The AI waits while the team is talking; "Let the AI reply
 * again" hands the chat back. Photos (a reference render, say) can go with
 * the message (owner, 12 Nov 2026). "Send order card" sends the order card for
 * the latest design and lets the AI file the order (owner, 22 Nov 2026).
 */
export function TeamComposer({ id, brandName, teamActive, onMessages, products = [], defaultProductId }: {
  id: string;
  brandName: string;
  teamActive: boolean;
  onMessages: (messages: UIMessage[]) => void;
  /** Products the order card can be for (catalog, plus the one this chat is about). */
  products?: { id: string; name: string }[];
  defaultProductId?: string;
}) {
  const [cardFor, setCardFor] = useState(defaultProductId ?? products[0]?.id ?? "");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [cardFullBody, setCardFullBody] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const canSend = Boolean(text.trim()) || photos.length > 0;

  // Free the preview URLs when photos are removed or sent.
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.preview)), [photos]);

  const addPhotos = (list: FileList | null) => {
    const picked = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (!picked.length) return;
    setError(photos.length + picked.length > TEAM_MAX_IMAGES ? `Up to ${TEAM_MAX_IMAGES} photos per message.` : null);
    setPhotos((prev) => [...prev, ...picked.map((file) => ({ file, preview: URL.createObjectURL(file) }))].slice(0, TEAM_MAX_IMAGES));
  };

  const post = async (body: { text: string } | { handBack: true } | { orderCard: { productId: string; fullBody: boolean } }) => {
    setBusy(true);
    setError(null);
    try {
      let init: RequestInit;
      if ("text" in body && photos.length > 0) {
        const fd = new FormData();
        fd.append("text", body.text);
        for (const p of photos) {
          const { blob, mediaType } = await downscaleImage(p.file);
          fd.append("photo", new File([blob], p.file.name || "photo.jpg", { type: mediaType }));
        }
        init = { method: "POST", body: fd };
      } else {
        init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
      }
      const res = await fetch(`/api/chat/${id}/team`, init);
      const data = (await res.json()) as { messages?: UIMessage[]; error?: string };
      if (!res.ok || !data.messages) throw new Error(data.error ?? "Couldn't send. Try again.");
      onMessages(data.messages);
      if ("text" in body) {
        setText("");
        setPhotos([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-primary/30 bg-surface p-3 shadow-[var(--shadow-soft)]" data-testid="team-composer">
      <p className="mb-2 px-1 text-xs font-semibold text-primary">
        Admin: reply as the {brandName} team. The customer sees it in this chat, and the AI waits while you talk.
      </p>
      {photos.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2 px-1" data-testid="team-photos">
          {photos.map((p, i) => (
            <li key={p.preview} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt={`Photo ${i + 1} to send`} className="size-16 rounded-xl border border-border object-cover" />
              <button
                type="button"
                aria-label={`Remove photo ${i + 1}`}
                disabled={busy}
                onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="team-photo-input"
        onChange={(e) => {
          addPhotos(e.currentTarget.files);
          e.currentTarget.value = "";
        }}
      />
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) void post({ text: text.trim() });
        }}
      >
        <Button
          type="button"
          variant="outline"
          disabled={busy || photos.length >= TEAM_MAX_IMAGES}
          aria-label="Add photos"
          title="Send a photo, such as a reference render"
          onClick={() => picker.current?.click()}
        >
          <ImagePlus />
        </Button>
        <Textarea
          aria-label="Team reply"
          rows={2}
          maxLength={2000}
          value={text}
          disabled={busy}
          placeholder="Type your message to the customer…"
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && canSend) {
              e.preventDefault();
              void post({ text: text.trim() });
            }
          }}
          className="min-h-0 flex-1 resize-none"
        />
        <Button type="submit" disabled={busy || !canSend} aria-label="Send team reply">
          {busy ? <Spinner className="size-4" /> : <Send />}
        </Button>
      </form>
      {products.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 px-1" data-testid="team-order-card">
          <Select aria-label="Order card product" value={cardFor} disabled={busy} onChange={(e) => setCardFor(e.currentTarget.value)} className="h-9 min-w-0 flex-1 text-sm">
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground" title="Full-length semi-realistic: 15 cm and up, 18 and 20 cm recommended">
            <input type="checkbox" checked={cardFullBody} disabled={busy} onChange={(e) => setCardFullBody(e.currentTarget.checked)} data-testid="team-order-card-full-body" />
            Full body
          </label>
          <Button type="button" size="sm" variant="soft" disabled={busy || !cardFor} onClick={() => void post({ orderCard: { productId: cardFor, fullBody: cardFullBody } })}>
            <ShoppingBag /> Send order card
          </Button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
        {teamActive ? (
          <button type="button" disabled={busy} onClick={() => void post({ handBack: true })} className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground underline underline-offset-2">
            <Undo2 className="size-3.5" /> Let the AI reply again
          </button>
        ) : (
          <span className="text-xs text-muted-foreground">The AI is answering this customer.</span>
        )}
        {error && (
          <p className="text-xs font-medium text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
