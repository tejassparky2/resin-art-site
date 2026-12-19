import "server-only";
import { generateText, type UIMessage } from "ai";
import { languageModel, llmCostUsd, llmProvider, modelIds } from "@/lib/ai/model";
import { recordUsage, setTitle } from "@/lib/data/sessions";
import { errStr, log } from "@/lib/log";

/**
 * Short title for a design session, from the customer's first message.
 * Text-only on purpose (cheap); photo-only chats get a friendly default.
 * Fire-and-forget: failures just leave the fallback title in place.
 */
export async function generateAndSaveTitle(sessionId: string, first: UIMessage): Promise<void> {
  const text = first.parts
    .filter((p) => p.type === "text")
    .map((p) => (p as { text: string }).text)
    .join(" ")
    .trim();
  const hasPhoto = first.parts.some((p) => p.type === "file");

  try {
    if (!text) {
      if (hasPhoto) await setTitle(sessionId, "Photo figurine design");
      return;
    }
    if (llmProvider() === "demo" || llmProvider() === "none") {
      await setTitle(sessionId, text.length > 48 ? `${text.slice(0, 48)}…` : text);
      return;
    }
    const { text: out, usage } = await generateText({
      model: languageModel("title"),
      system:
        "You title chats for a custom 3D-printed figurine studio. Reply with ONLY a 3-6 word title, no quotes, no trailing punctuation. Examples: 'Couple scooter figurine', 'Golden retriever figurine', 'Graduation gift idea'.",
      prompt: text.slice(0, 1000),
      maxOutputTokens: 30,
    });
    const title = out.trim().replace(/^["'“]|["'”]$/g, "").slice(0, 80);
    if (title) await setTitle(sessionId, title);
    const input = usage.inputTokens ?? 0;
    const output = usage.outputTokens ?? 0;
    await recordUsage(sessionId, input, output, llmCostUsd(modelIds()?.title ?? "", input, output));
  } catch (err) {
    log("warn", "title_failed", { sessionId, err: errStr(err) });
  }
}
