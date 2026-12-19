"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { ArrowUp, ImagePlus, X } from "lucide-react";
import { Spinner } from "@/components/ui/primitives";
import { track } from "@/components/site/analytics";
import { cn } from "@/lib/utils";

type Staged = { id: string; file: File; preview: string };

/**
 * Message box: text plus staged photos (button, paste, or drop), sent
 * together. Enter sends, Shift+Enter adds a line.
 */
export function Composer({
  busy,
  uploading,
  onSend,
}: {
  busy: boolean;
  uploading: boolean;
  onSend: (text: string, files: File[]) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [staged, setStaged] = useState<Staged[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  // Object URLs are revoked when a photo is removed/sent and on unmount.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const all = urls.current;
    return () => all.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  const release = (list: Staged[]) =>
    list.forEach((s) => {
      URL.revokeObjectURL(s.preview);
      urls.current.delete(s.preview);
    });

  const add = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return;
    const room = Math.max(0, 4 - staged.length);
    const next = images.slice(0, room).map((file) => {
      const preview = URL.createObjectURL(file);
      urls.current.add(preview);
      return { id: crypto.randomUUID(), file, preview };
    });
    setStaged((prev) => [...prev, ...next]);
  };

  const canSend = !busy && !uploading && (text.trim().length > 0 || staged.length > 0);

  const send = async () => {
    if (!canSend) return;
    const ok = await onSend(text.trim(), staged.map((s) => s.file));
    if (ok) {
      setText("");
      release(staged);
      setStaged([]);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const onPaste = (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData.files);
    if (files.some((f) => f.type.startsWith("image/"))) {
      e.preventDefault();
      add(files);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    add(Array.from(e.dataTransfer.files));
  };

  return (
    <div
      className={cn(
        "rounded-[1.75rem] border bg-surface p-2 shadow-[var(--shadow-soft)] transition focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10",
        dragging ? "border-primary bg-primary-soft" : "border-border",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="composer-file-input"
        onChange={(e) => {
          if (e.currentTarget.files?.length) track("studio_photo_chosen", { photos: e.currentTarget.files.length });
          add(Array.from(e.currentTarget.files ?? []));
          e.currentTarget.value = "";
        }}
      />
      {staged.length > 0 && (
        <div className="flex gap-2 px-2 pt-2 pb-1">
          {staged.map((s) => (
            <div key={s.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.preview} alt="" className="size-16 rounded-xl border border-border object-cover" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => {
                  release([s]);
                  setStaged((prev) => prev.filter((p) => p.id !== s.id));
                }}
                className="absolute -top-1.5 -right-1.5 rounded-full bg-foreground p-0.5 text-background"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2">
        <button
          type="button"
          aria-label="Add photos"
          disabled={uploading}
          onClick={() => fileInput.current?.click()}
          className="mb-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-primary-soft hover:text-primary disabled:opacity-50"
        >
          <ImagePlus className="size-5" />
        </button>
        <textarea
          ref={area}
          rows={1}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          maxLength={4000}
          placeholder={busy ? "Working on it…" : "Ask for a change or add photos…"}
          aria-label="Message"
          className="max-h-44 min-h-10 flex-1 resize-none bg-transparent py-2.5 text-[15px] outline-none placeholder:text-muted-foreground/70"
        />
        <button
          type="button"
          aria-label="Send"
          disabled={!canSend}
          onClick={() => void send()}
          className="mb-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-hover disabled:bg-muted disabled:text-muted-foreground"
        >
          {busy || uploading ? <Spinner className="size-4" /> : <ArrowUp className="size-5" />}
        </button>
      </div>
    </div>
  );
}
