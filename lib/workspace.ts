import type { UIMessage } from "ai";

/**
 * Everything the studio knows about a design is derived from the message
 * history — identically on the client (for display) and the server (to
 * resolve image ids for tools). Nothing extra travels in requests.
 */

export type WorkspaceImage = {
  id: string;
  url: string;
  kind: "uploaded" | "generated";
  label: string;
};

/** Tools whose output carries generated image(s). */
export const IMAGE_TOOLS = [
  "createFigurinePreviews",
  "createSemiRealisticFullBody",
  "quickEdit",
  "restyleImage",
  "makePrintReady",
] as const;
export type ImageTool = (typeof IMAGE_TOOLS)[number];

const IMAGE_TOOL_PARTS = new Set<string>(IMAGE_TOOLS.map((t) => `tool-${t}`));

type LoosePart = {
  type: string;
  mediaType?: string;
  url?: string;
  state?: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown> & {
    imageUrl?: string;
    imageUrls?: string[];
    optionLabels?: string[];
    label?: string;
    error?: string;
  };
};

function parts(m: UIMessage): LoosePart[] {
  return m.parts as unknown as LoosePart[];
}

/**
 * Image ids are `${messageId}:${partIndex}` (plus `:${option}` for
 * multi-image outputs), so they're stable across client and server.
 */
export function deriveWorkspace(messages: UIMessage[]): WorkspaceImage[] {
  const images: WorkspaceImage[] = [];
  let uploaded = 0;
  let generated = 0;
  let team = 0;
  for (const m of messages) {
    const fromTeam = m.role === "assistant" && (m.metadata as { team?: unknown } | undefined)?.team === true;
    parts(m).forEach((p, i) => {
      // An image the owner sent in the chat (a design finished by hand, owner 22 Nov 2026):
      // a design the AI and the order card can use, like a generated one.
      if (fromTeam && p.type === "file" && p.mediaType?.startsWith("image/") && p.url) {
        team += 1;
        images.push({ id: `${m.id}:${i}`, url: p.url, kind: "generated", label: team === 1 ? "design from our team" : `design from our team ${team}` });
      }
      if (m.role === "user" && p.type === "file" && p.mediaType?.startsWith("image/") && p.url) {
        uploaded += 1;
        images.push({
          id: `${m.id}:${i}`,
          url: p.url,
          kind: "uploaded",
          label: uploaded === 1 ? "customer photo" : `customer photo ${uploaded}`,
        });
      }
      if (
        m.role === "assistant" &&
        IMAGE_TOOL_PARTS.has(p.type) &&
        p.state === "output-available" &&
        p.output &&
        !p.output.error
      ) {
        const urls = p.output.imageUrls ?? (p.output.imageUrl ? [p.output.imageUrl] : []);
        const multi = urls.length > 1;
        urls.forEach((url, k) => {
          generated += 1;
          const option = multi ? ` (${p.output?.optionLabels?.[k] ?? `option ${k + 1}`})` : "";
          images.push({
            id: multi ? `${m.id}:${i}:${k}` : `${m.id}:${i}`,
            url,
            kind: "generated",
            label: `${p.output?.label ?? "design"} ${generated}${option}`,
          });
        });
      }
    });
  }
  return images;
}

/**
 * Paid image operations already run in this session (attempts, not just
 * successes — failed calls cost money too). Enforces per-session caps.
 */
export function countImageOps(messages: UIMessage[]): { previews: number; edits: number; total: number } {
  let previews = 0;
  let edits = 0;
  for (const m of messages) {
    if (m.role !== "assistant") continue;
    for (const p of parts(m)) {
      if (!IMAGE_TOOL_PARTS.has(p.type)) continue;
      if (p.state !== "output-available" && p.state !== "output-error") continue;
      if (p.type === "tool-createFigurinePreviews") previews += 1;
      else edits += 1;
    }
  }
  return { previews, edits, total: previews + edits };
}

export type OrderSummary = {
  designUrl?: string;
  productId?: string;
  productName?: string;
  sizeLabel?: string;
  baseText?: string;
  orderId?: string;
  priceInr?: number | null;
  imageCount: number;
};

/** The live "Your order" panel, from tool outputs in the conversation. */
export function deriveOrderSummary(messages: UIMessage[]): OrderSummary {
  const summary: OrderSummary = { imageCount: deriveWorkspace(messages).length };
  // Latest multi-option output, so "I'll go with the X look" can pick one.
  let options: { urls: string[]; labels: string[] } | null = null;
  for (const m of messages) {
    if (m.role === "user" && options) {
      const text = parts(m)
        .filter((p) => p.type === "text")
        .map((p) => String((p as { text?: string }).text ?? ""))
        .join(" ");
      const chosen = /go with the (.+?) (?:look|style|option)/i.exec(text)?.[1]?.toLowerCase();
      const idx = chosen ? options.labels.findIndex((l) => l.toLowerCase() === chosen) : -1;
      if (idx >= 0) summary.designUrl = options.urls[idx];
    }
    for (const p of parts(m)) {
      if (p.state !== "output-available" || !p.output || p.output.error) continue;
      const o = p.output as Record<string, unknown>;
      if (IMAGE_TOOL_PARTS.has(p.type) && typeof o.imageUrl === "string") {
        summary.designUrl = o.imageUrl;
      }
      if (IMAGE_TOOL_PARTS.has(p.type) && Array.isArray(o.imageUrls)) {
        options = { urls: o.imageUrls as string[], labels: (o.optionLabels as string[] | undefined) ?? [] };
      }
      if (p.type === "tool-saveOrderDetails") {
        if (typeof o.sizeLabel === "string") summary.sizeLabel = o.sizeLabel;
        if (typeof o.baseText === "string") summary.baseText = o.baseText || undefined;
      }
      if (p.type === "tool-showOrderCard") {
        if (typeof o.imageUrl === "string") summary.designUrl = o.imageUrl;
        if (typeof o.productId === "string") summary.productId = o.productId;
        if (typeof o.productName === "string") summary.productName = o.productName;
      }
      if (p.type === "tool-placeOrder" && o.ok) {
        summary.orderId = o.orderId as string;
        summary.productName = o.productName as string;
        summary.sizeLabel = o.sizeLabel as string;
        summary.baseText = (o.baseText as string) || undefined;
        summary.priceInr = (o.priceInr as number | null) ?? null;
        if (typeof o.imageUrl === "string") summary.designUrl = o.imageUrl;
      }
    }
  }
  return summary;
}

/**
 * The design to show when the owner shares this chat (WhatsApp link preview,
 * "Copy photo"): the one the customer chose or ordered, else their latest
 * generated design. Never their own uploaded photo.
 */
export function shareDesignUrl(messages: UIMessage[]): string | null {
  return shareDesignUrls(messages)[0] ?? null;
}

/**
 * Every design to send the customer (owner, 9 Nov 2026: they send both
 * previews on WhatsApp): the one they chose or ordered, else the whole latest
 * set of designs (both preview looks, recommended first; or the latest edit).
 * Never their own uploaded photo.
 */
export function shareDesignUrls(messages: UIMessage[]): string[] {
  const chosen = deriveOrderSummary(messages).designUrl;
  if (chosen) return [chosen];
  let latest: string[] = [];
  for (const m of messages) {
    if (m.role !== "assistant") continue;
    for (const p of parts(m)) {
      if (!IMAGE_TOOL_PARTS.has(p.type) || p.state !== "output-available" || !p.output || p.output.error) continue;
      const urls = p.output.imageUrls ?? (p.output.imageUrl ? [p.output.imageUrl] : []);
      if (urls.length) latest = urls;
    }
  }
  return latest;
}

/** Fallback session title from the first user message. */
export function fallbackTitle(first: UIMessage | null | undefined): string {
  if (!first) return "New design";
  for (const p of parts(first)) {
    if (p.type === "text") {
      const t = String((p as { text?: string }).text ?? "").trim();
      if (t) return t.length > 60 ? `${t.slice(0, 60)}…` : t;
    }
  }
  return parts(first).some((p) => p.type === "file") ? "Photo design" : "New design";
}
