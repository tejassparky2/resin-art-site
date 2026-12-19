import { loadMessages } from "@/lib/data/sessions";
import { designCard } from "@/lib/design-images";
import { serverOrigin } from "@/lib/server-origin";
import { UUID_RE } from "@/lib/utils";
import { shareDesignUrls } from "@/lib/workspace";

/**
 * The WhatsApp link-preview picture for a design chat (owner, 9 Nov 2026):
 * the customer's designs side by side on one wide 1200×630 JPEG, so the link
 * shows them big — no need to send the images by hand. ?v= changes with the
 * designs (see designCardVersion), so a cached copy is never stale.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return new Response("Not found", { status: 404 });
  const [messages, origin] = await Promise.all([loadMessages(id).catch(() => []), serverOrigin()]);
  const urls = shareDesignUrls(messages);
  const card = urls.length ? await designCard(urls, origin) : null;
  if (!card) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(card), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(card.length),
      "Cache-Control": "public, max-age=86400",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
