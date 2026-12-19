import type { LanguageModel } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createAnthropic } from "@ai-sdk/anthropic";

/**
 * Which LLM powers the studio assistant. First match wins:
 *   DEMO_MODE=true      → scripted demo assistant (no API calls, for trying/testing)
 *   ANTHROPIC_API_KEY   → Anthropic API directly
 *   AI_GATEWAY_API_KEY  → Vercel AI Gateway
 *   FAL_KEY             → fal.ai's OpenAI-compatible LLM router (OpenRouter) —
 *                         so a single fal key runs both chat and images.
 * LLM_MODEL / LLM_TITLE_MODEL override the default model ids per provider.
 */
export type LlmProvider = "demo" | "anthropic" | "gateway" | "fal" | "none";

export function llmProvider(): LlmProvider {
  if (process.env.DEMO_MODE === "true") return "demo";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.AI_GATEWAY_API_KEY) return "gateway";
  if (process.env.FAL_KEY) return "fal";
  return "none";
}

const DEFAULTS: Record<Exclude<LlmProvider, "demo" | "none">, { chat: string; title: string }> = {
  anthropic: { chat: "claude-opus-5", title: "claude-haiku-4-5" },
  gateway: { chat: "anthropic/claude-opus-5", title: "anthropic/claude-haiku-4.5" },
  fal: { chat: "anthropic/claude-opus-5", title: "anthropic/claude-haiku-4.5" },
};

export const FAL_LLM_BASE_URL = "https://fal.run/openrouter/router/openai/v1";

export function modelIds(): { chat: string; title: string } | null {
  const p = llmProvider();
  if (p === "demo" || p === "none") return null;
  return {
    chat: process.env.LLM_MODEL || DEFAULTS[p].chat,
    title: process.env.LLM_TITLE_MODEL || DEFAULTS[p].title,
  };
}

type Body = Record<string, unknown> & { model?: unknown; messages?: unknown };

/**
 * Prompt caching for Claude through OpenRouter: a cache breakpoint must sit
 * on a content *part*, so a system message carrying `cache_control` is
 * rewritten from a plain string into one text part with the marker; and a
 * request-level `cache_control` lets the conversation so far be cached too.
 * Other models pass through untouched.
 */
export function withClaudeCaching(body: Body): Body {
  if (typeof body.model !== "string" || !body.model.startsWith("anthropic/") || !Array.isArray(body.messages)) return body;
  const messages = body.messages.map((m: Record<string, unknown>) => {
    if (m.role !== "system" || !m.cache_control || typeof m.content !== "string") return m;
    const { cache_control, content, ...rest } = m;
    return { ...rest, content: [{ type: "text", text: content, cache_control }] };
  });
  return { ...body, messages, cache_control: { type: "ephemeral" } };
}

function falRouter() {
  return createOpenAICompatible({
    name: "fal-openrouter",
    baseURL: FAL_LLM_BASE_URL,
    // fal authenticates with "Key <FAL_KEY>", not a Bearer token.
    headers: { Authorization: `Key ${process.env.FAL_KEY}` },
    includeUsage: true,
    transformRequestBody: withClaudeCaching,
  });
}

/** A real (non-demo) model; throws when nothing is configured. */
export function languageModel(kind: "chat" | "title"): LanguageModel {
  const p = llmProvider();
  const ids = modelIds();
  if (!ids) throw new Error("No AI provider configured. Set FAL_KEY (or ANTHROPIC_API_KEY / AI_GATEWAY_API_KEY).");
  const id = ids[kind];
  switch (p) {
    case "anthropic":
      return createAnthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
        // Only honour an explicit override; never inherit a stray shell ANTHROPIC_BASE_URL.
        baseURL: process.env.ANTHROPIC_API_BASE_URL || "https://api.anthropic.com/v1",
        // A key made at organization level (not inside a workspace) must name its workspace.
        ...(process.env.ANTHROPIC_WORKSPACE_ID ? { headers: { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } } : {}),
      })(id);
    case "gateway":
      return id; // plain string ids route through the AI Gateway
    case "fal":
      return falRouter().chatModel(id);
    default:
      throw new Error("No AI provider configured.");
  }
}

/** USD per token, for the admin cost column. Matched by model-id substring. */
const PRICES: { match: RegExp; input: number; output: number }[] = [
  { match: /opus-5-5|opus-5\.5/, input: 4e-6, output: 20e-6 },
  { match: /opus/, input: 5e-6, output: 25e-6 },
  { match: /sonnet/, input: 2e-6, output: 10e-6 },
  { match: /haiku/, input: 1e-6, output: 5e-6 },
];

/**
 * Cache-aware: `inputTokens` is the total; cache reads cost 0.1× and cache
 * writes 1.25× the input price (Anthropic's 5-minute cache).
 */
export function llmCostUsd(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
  cache: { read?: number; write?: number } = {},
): number {
  const price = PRICES.find((p) => p.match.test(modelId));
  if (!price) return 0;
  const read = Math.max(0, cache.read ?? 0);
  const write = Math.max(0, cache.write ?? 0);
  const plain = Math.max(0, inputTokens - read - write);
  return (plain + read * 0.1 + write * 1.25) * price.input + outputTokens * price.output;
}
