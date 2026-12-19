import "server-only";
import { ToolLoopAgent, isStepCount, pruneMessages, type ModelMessage } from "ai";
import { agentContextSchema, type AgentContext } from "@/lib/ai/context";
import { createDemoModel } from "@/lib/ai/demo-model";
import { languageModel, llmProvider } from "@/lib/ai/model";
import { buildSystemMessages } from "@/lib/ai/prompt";
import { tools } from "@/lib/ai/tools";
import { DEFAULT_SETTINGS } from "@/lib/site-types";

const EMPTY_CONTEXT: AgentContext = {
  sessionId: "",
  images: [],
  imageOps: { previews: 0, edits: 0, total: 0 },
  summary: { imageCount: 0 },
  products: [],
  settings: DEFAULT_SETTINGS,
  policies: [],
  origin: "",
};

/**
 * Signed reasoning blocks must be replayed untouched while a tool turn is
 * still in progress, but completed turns can drop them — and replaying
 * reconstructed ones can be rejected as modified. Prune once a new user turn
 * begins; leave active tool continuations alone.
 */
export function pruneCompletedTurnReasoning(
  prompt: string | ModelMessage[] | undefined,
): string | ModelMessage[] | undefined {
  if (!Array.isArray(prompt) || prompt.at(-1)?.role !== "user") return prompt;
  return pruneMessages({ messages: prompt, reasoning: "all" });
}

const toolContexts = (ctx: AgentContext) => ({
  createFigurinePreviews: ctx,
  createSemiRealisticFullBody: ctx,
  quickEdit: ctx,
  restyleImage: ctx,
  makePrintReady: ctx,
  showOrderCard: ctx,
  placeOrder: ctx,
  requestHuman: ctx,
});

/**
 * Reply speed on the Claude API (owner, 7 Dec 2026: "if it's slow users leave before
 * response"). Effort is the main speed lever on current Claude models; the studio chat
 * runs at low effort unless LLM_EFFORT says otherwise. LLM_SPEED=fast turns on fast
 * mode (Opus 5.5 only, about 2.5x faster output at 2x the price).
 */
export function speedOptions(): { anthropic?: { effort?: "low" | "medium" | "high"; speed?: "fast" } } {
  if (llmProvider() !== "anthropic") return {};
  const e = process.env.LLM_EFFORT;
  const effort = e === "medium" || e === "high" ? e : "low";
  return { anthropic: { effort, ...(process.env.LLM_SPEED === "fast" ? { speed: "fast" as const } : {}) } };
}

/**
 * The studio agent: the AI SDK's tool loop with our instructions and tools.
 * Per-request state (catalog, settings, image workspace, order summary)
 * arrives as call options; prepareCall turns it into the system prompt, the
 * model and the tool context.
 */
export const studioAgent = new ToolLoopAgent({
  model: createDemoModel(EMPTY_CONTEXT),
  tools,
  stopWhen: isStepCount(5),
  callOptionsSchema: agentContextSchema,
  toolsContext: toolContexts(EMPTY_CONTEXT),
  prepareCall: ({ options, ...call }) => ({
    ...call,
    model: llmProvider() === "demo" ? createDemoModel(options) : languageModel("chat"),
    providerOptions: { ...call.providerOptions, ...speedOptions() },
    prompt: pruneCompletedTurnReasoning(call.prompt),
    instructions: buildSystemMessages(options),
    toolsContext: toolContexts(options),
  }),
});
