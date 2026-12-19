/**
 * Estimated fal.ai spend per image operation, used by admin → Chats and
 * admin → Analytics → AI spend. Chat (LLM) costs are measured per call from
 * token usage; image costs are estimates per operation.
 */
export const PREVIEW_USD = 0.14; // one preview pair (two styles)
export const EDIT_USD = 0.04; // a quick edit, restyle or print-ready pass

/**
 * fal's price per call, logged in ai_usage from 8 Dec 2026 when a call goes to fal
 * (OpenAI-direct calls log their real token cost). Adds up to the estimates above:
 * a preview pair = background + medium + low + medium ≈ $0.14.
 */
export const FAL_USD = {
  removeBg: 0.001,
  nano: 0.04,
  gpt: { low: 0.02, medium: 0.06, high: 0.2 } as Record<"low" | "medium" | "high", number>,
} as const;

export const PREVIEW_TOOL = "tool-createFigurinePreviews";
// A semi-realistic full-body render is one image (background removal + one gpt-image pass), so it counts with the edits.
export const EDIT_TOOLS = ["tool-quickEdit", "tool-restyleImage", "tool-makePrintReady", "tool-createSemiRealisticFullBody"] as const;
