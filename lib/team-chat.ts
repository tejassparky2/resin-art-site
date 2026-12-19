import type { UIMessage } from "ai";
import { FULL_BODY_SIZE_RULE, fullBodyRealisticSizes, fullBodyRecommendedSizeIds } from "@/lib/ai/full-body";

/**
 * The owner typing to a customer inside their studio chat (owner, 4 Nov 2026:
 * "he gave a number which doesn't have WhatsApp"). A team message is stored
 * as an assistant message with `metadata.team`; while the latest assistant
 * message is from the team (and not handed back, and under 12 hours old) the
 * AI stays quiet and the customer's replies go to the owner on Telegram.
 */
export type TeamMeta = { team: true; at: string; by: string; handedBack?: boolean };

export const TEAM_QUIET_MS = 12 * 60 * 60_000;

export function teamMeta(m: Pick<UIMessage, "role" | "metadata">): TeamMeta | null {
  const meta = m.metadata as Partial<TeamMeta> | undefined;
  return m.role === "assistant" && meta?.team === true ? (meta as TeamMeta) : null;
}

/** True while the team is talking to the customer (the AI waits). */
export function teamModeActive(messages: Pick<UIMessage, "role" | "metadata">[], now = Date.now()): boolean {
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const meta = lastAssistant ? teamMeta(lastAssistant) : null;
  return Boolean(meta && !meta.handedBack && now - Date.parse(meta.at) < TEAM_QUIET_MS);
}

/** Most photos the owner can send in one team message. */
export const TEAM_MAX_IMAGES = 4;

export type TeamImage = { url: string; mediaType: string };

/**
 * A team message: optional images first (a reference render, like a WhatsApp
 * photo with a caption), then the text. Owner, 12 Nov 2026: "option to send
 * photos previews in studio chat".
 */
export function teamMessage(text: string, by: string, images: TeamImage[] = []): UIMessage {
  const parts: UIMessage["parts"] = [
    ...images.map((img, i) => ({ type: "file" as const, mediaType: img.mediaType, url: img.url, filename: `team-image-${i + 1}` })),
    ...(text ? [{ type: "text" as const, text }] : []),
  ];
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    parts,
    metadata: { team: true, at: new Date().toISOString(), by } satisfies TeamMeta,
  };
}

/**
 * The order card, sent by the owner from the team box (owner, 22 Nov 2026:
 * "send them order card"). The same tool part the AI's showOrderCard makes, so
 * the studio shows the same card. Not a team message: the AI takes the chat
 * back, so it files the order when "Place my order: …" arrives.
 */
export function orderCardMessage(input: {
  imageId: string;
  imageUrl: string;
  product: { id: string; name: string; sizes: { id: string; label: string; priceInr: number | null }[] };
  by: string;
  /** Full-length semi-realistic design: 15 cm and up, 18 and 20 cm recommended (owner, 8 Dec 2026). */
  fullBody?: boolean;
}): UIMessage {
  const sizes = input.fullBody ? fullBodyRealisticSizes(input.product.sizes) : input.product.sizes;
  const recommendedSizeIds = input.fullBody ? fullBodyRecommendedSizeIds(sizes) : [];
  const fullBodyOut = recommendedSizeIds.length ? { recommendedSizeIds, defaultSizeId: recommendedSizeIds[0], sizeRule: FULL_BODY_SIZE_RULE } : {};
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    parts: [
      { type: "text", text: "Here's your order card — pick a size, add the name for the base and your delivery address, then tap Place order." },
      {
        type: "tool-showOrderCard",
        toolCallId: `team-${crypto.randomUUID()}`,
        state: "output-available",
        input: { imageId: input.imageId, productId: input.product.id, fullBodySemiRealistic: Boolean(input.fullBody) },
        output: { imageUrl: input.imageUrl, productId: input.product.id, productName: input.product.name, sizes, ...fullBodyOut },
      },
    ] as UIMessage["parts"],
    metadata: { orderCardBy: input.by, at: new Date().toISOString() },
  };
}

/**
 * What the AI sees: team messages are marked as the human team's, not its own
 * words. Images the team sent become a note (the model can't open our private
 * file links from an assistant turn).
 */
export function forModel<M extends UIMessage>(messages: M[]): M[] {
  return messages.map((m) => {
    if (!teamMeta(m)) return m;
    // Same ids as deriveWorkspace gives these images, so the AI can order or edit the team's design.
    const ids = m.parts.flatMap((p, i) => (p.type === "file" ? [`${m.id}:${i}`] : []));
    const images = ids.length;
    const parts = m.parts
      .filter((p) => p.type !== "file")
      .map((p) => (p.type === "text" ? { ...p, text: `[Message from our human team, not from you]: ${p.text}` } : p));
    if (images > 0) {
      parts.unshift({
        type: "text",
        text: `[Our human team sent the customer ${images === 1 ? "an image" : `${images} images`} (a design), not you. Workspace id${images === 1 ? "" : "s"}: ${ids.join(", ")}]`,
      });
    }
    return { ...m, parts } as M;
  });
}

/** Plain text of a message (for alerts). */
export function messageText(m: Pick<UIMessage, "parts">): string {
  return m.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join(" ")
    .trim();
}
