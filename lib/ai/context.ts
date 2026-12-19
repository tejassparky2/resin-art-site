import { z } from "zod";
import type { Product, SiteSettings } from "@/lib/site-types";
import type { OrderSummary, WorkspaceImage } from "@/lib/workspace";

/**
 * Per-request context for the studio agent, derived server-side from the
 * persisted conversation + database. Feeds the dynamic instructions and the
 * tools (image id -> url resolution, catalog prices, session id).
 */
export const agentContextSchema = z.object({
  sessionId: z.string(),
  images: z.array(
    z.object({
      id: z.string(),
      url: z.string(),
      kind: z.enum(["uploaded", "generated"]),
      label: z.string(),
    }),
  ),
  imageOps: z.object({ previews: z.number(), edits: z.number(), total: z.number() }),
  summary: z.custom<OrderSummary>(),
  products: z.custom<Product[]>(),
  settings: z.custom<SiteSettings>(),
  /** Published store policies the assistant may quote. */
  policies: z.array(z.object({ title: z.string(), body: z.string() })).default([]),
  customerWhatsapp: z.string().optional(),
  customerName: z.string().optional(),
  /** Visitor IP for this turn, stored on orders. */
  customerIp: z.string().optional(),
  /** Absolute site origin, for payment callback links. */
  origin: z.string(),
});

export type AgentContext = z.infer<typeof agentContextSchema>;

export function resolveImage(ctx: AgentContext, id: string): WorkspaceImage | undefined {
  return ctx.images.find((img) => img.id === id);
}

// Per-session spend caps. A preview pair is ~$0.14 on fal, an edit $0.004-0.06.
export const PREVIEW_CAP = 4;
export const TOTAL_IMAGE_OPS_CAP = 15;

/** null when allowed; otherwise an { error } the model relays warmly. */
export function imageBudgetExceeded(
  ctx: AgentContext,
  kind: "preview" | "edit",
): { error: string } | null {
  // Server-side twin of the studio's "add your WhatsApp number to upload"
  // step: no number on this chat → no paid image work, even if someone
  // calls the API directly instead of using the studio.
  if (!ctx.customerWhatsapp) {
    return {
      error:
        "No WhatsApp number is saved for this chat yet, so images can't be made. Do NOT retry. Ask the customer warmly to tap the photo button and add their WhatsApp number when the studio asks — then send the photo again.",
    };
  }
  const contact = ctx.settings.whatsapp
    ? " or offer to continue with our team on WhatsApp"
    : " or offer to hand them to our team";
  if (kind === "preview" && ctx.imageOps.previews >= PREVIEW_CAP) {
    return {
      error: `This session has reached its limit of fresh previews. Do NOT retry. Tell the customer warmly that we've explored several looks and it's time to pick a favourite — offer small edits to their preferred design${contact}.`,
    };
  }
  if (ctx.imageOps.total >= TOTAL_IMAGE_OPS_CAP) {
    return {
      error: `This session has reached its image-generation limit. Do NOT retry. Help the customer pick the best design so far and place the order${contact}.`,
    };
  }
  return null;
}
