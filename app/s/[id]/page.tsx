import type { Metadata } from "next";
import Link from "next/link";
import { Studio } from "@/components/studio/studio";
import { buttonClass } from "@/components/ui/button";
import { loadMessages } from "@/lib/data/sessions";
import { getSettings } from "@/lib/data/site";
import { CARD, designCardVersion } from "@/lib/design-images";
import { serverOrigin } from "@/lib/server-origin";
import { loadStudioPageData } from "@/lib/studio-page";
import { UUID_RE } from "@/lib/utils";
import { shareDesignUrls } from "@/lib/workspace";

export const dynamic = "force-dynamic";

/**
 * Link preview (WhatsApp, Telegram…) shows the customer's chosen design when
 * the owner sends them this link (owner, 5 Nov 2026).
 */
export async function generateMetadata({ params }: PageProps<"/s/[id]">): Promise<Metadata> {
  const base: Metadata = { title: "Design studio", robots: { index: false, follow: false } };
  const { id } = await params;
  if (!UUID_RE.test(id)) return base;
  const [messages, settings, origin] = await Promise.all([loadMessages(id), getSettings(), serverOrigin()]);
  const designs = shareDesignUrls(messages).filter((u) => u.startsWith("/"));
  if (!designs.length) return base;
  // One wide JPEG with their designs side by side: WhatsApp shows it as a big
  // preview (a tall single image only gets a small thumbnail). Owner, 9 Nov 2026.
  const image = `${origin}/s/${id}/card?v=${designCardVersion(designs)}`;
  const title = `Your 3D figurine design · ${settings.brandName}`;
  const description = "See your design and order it here. Free delivery across India in 7–10 days.";
  return {
    ...base,
    title,
    openGraph: {
      title,
      description,
      images: [{ url: image, width: CARD.width, height: CARD.height, type: "image/jpeg", alt: "Your 3D figurine design" }],
      type: "website",
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/**
 * A design session. The conversation is loaded from the database and
 * replayed; the order summary and image workspace re-derive from it.
 */
export default async function SessionPage({ params, searchParams }: PageProps<"/s/[id]">) {
  const { id } = await params;
  const { product, style } = await searchParams;
  if (!UUID_RE.test(id)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg font-semibold">This design link isn&apos;t valid.</p>
        <Link href="/studio" className={buttonClass("primary", "md")}>Start a new design</Link>
      </div>
    );
  }

  const props = await loadStudioPageData(id, { product: typeof product === "string" ? product : undefined, style });
  return <Studio {...props} />;
}
