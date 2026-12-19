import type { Metadata } from "next";
import Link from "next/link";
import { ImageIcon, MessagesSquare, Plus } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { listOwnerImages } from "@/lib/data/sessions";
import { getOwnerId } from "@/lib/owner";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My images", robots: { index: false } };

/** Every photo and design across this browser's sessions. */
export default async function ImagesPage() {
  const images = await listOwnerImages(await getOwnerId());
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">My images</h1>
          <p className="mt-1 text-sm text-muted-foreground">Tap any image to jump back into its design.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/chats" className={buttonClass("outline", "sm")}>
            <MessagesSquare /> My designs
          </Link>
          <a href="/studio" className={buttonClass("primary", "sm")}>
            <Plus /> New design
          </a>
        </div>
      </header>
      {images.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed border-border bg-surface px-6 py-16 text-center">
          <ImageIcon className="size-10 text-primary" />
          <p className="max-w-sm text-muted-foreground">No images yet. Upload a photo in the studio and your photos and designs will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((img) => (
            <Link
              key={img.sessionId + img.id}
              href={`/s/${img.sessionId}`}
              title={`${img.sessionTitle} · ${img.label}`}
              className="group relative block overflow-hidden rounded-2xl border border-border bg-white"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={img.label} loading="lazy" className="aspect-square w-full object-contain transition duration-300 group-hover:scale-105" />
              <span className="absolute top-2 left-2 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-semibold capitalize">
                {img.kind === "uploaded" ? "Photo" : "Design"}
              </span>
              <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-3 pt-8 pb-2 text-xs text-white opacity-0 transition group-hover:opacity-100">
                {img.sessionTitle}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
