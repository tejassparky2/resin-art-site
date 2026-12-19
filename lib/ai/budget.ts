import "server-only";
import type { AgentContext } from "@/lib/ai/context";
import { errStr, log } from "@/lib/log";
import { rateLimit } from "@/lib/ratelimit";

/**
 * Daily image budget per visitor IP, across ALL their chats. The per-chat
 * caps (PREVIEW_CAP / TOTAL_IMAGE_OPS_CAP) are easy to sidestep by opening a
 * new chat; this stops a bot or abuser running up the fal bill. Set
 * generously: Indian mobile networks put many people behind one IP, and a
 * real customer needs only a couple of preview rounds.
 */
export const DAILY_PREVIEWS_PER_IP = 8;
export const DAILY_IMAGE_OPS_PER_IP = 40;
const DAY = 24 * 60 * 60;

export async function dailyImageBudgetExceeded(
  ctx: AgentContext,
  kind: "preview" | "edit",
): Promise<{ error: string } | null> {
  const ip = ctx.customerIp;
  if (!ip) return null;
  const contact = ctx.settings.whatsapp ? " and offer to continue with our team on WhatsApp right away" : " and offer to hand them to our team";
  const tooMany = {
    error: `The daily image limit for this connection has been reached. Do NOT retry. Tell the customer warmly that the free previews are paused for today — they can pick their favourite design so far and order it, or come back tomorrow for more previews${contact}.`,
  };
  try {
    if (kind === "preview" && !(await rateLimit(`img-previews:${ip}`, DAILY_PREVIEWS_PER_IP, DAY)).ok) {
      log("warn", "image_daily_cap", { kind, sessionId: ctx.sessionId });
      return tooMany;
    }
    if (!(await rateLimit(`img-ops:${ip}`, DAILY_IMAGE_OPS_PER_IP, DAY)).ok) {
      log("warn", "image_daily_cap", { kind: "total", sessionId: ctx.sessionId });
      return tooMany;
    }
  } catch (err) {
    log("error", "image_daily_cap_failed", { err: errStr(err) }); // fail open, like rateLimit itself
  }
  return null;
}
