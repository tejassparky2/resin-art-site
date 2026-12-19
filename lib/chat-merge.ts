import type { UIMessage } from "ai";

/**
 * The server owns the conversation: clients send only their newest message
 * and it is merged into the persisted history here. This stops a client from
 * rewriting history (e.g. to reset per-session image budgets or forge tool
 * results). Pure function — unit tested.
 */
export type MergeResult = { ok: true; messages: UIMessage[] } | { ok: false; error: string };

const MAX_TEXT = 4000;
const MAX_FILES = 4;
const TYPED_INSTEAD = "(the customer typed a reply instead — see their next message)";

type ToolPart = { type: string; toolCallId?: string; state?: string; output?: unknown };

function answerPendingQuestions(msg: UIMessage): UIMessage {
  let changed = false;
  const parts = msg.parts.map((p) => {
    const tp = p as unknown as ToolPart;
    if (tp.type === "tool-askCustomer" && tp.state === "input-available") {
      changed = true;
      return { ...p, state: "output-available", output: TYPED_INSTEAD } as unknown as typeof p;
    }
    return p;
  });
  return changed ? { ...msg, parts } : msg;
}

export function mergeIncomingMessage(
  history: UIMessage[],
  incoming: unknown,
  isAllowedFileUrl: (url: string) => boolean,
): MergeResult {
  if (!incoming || typeof incoming !== "object") return { ok: false, error: "Missing message" };
  const msg = incoming as UIMessage;
  if (typeof msg.id !== "string" || !msg.id || msg.id.length > 100 || !Array.isArray(msg.parts)) {
    return { ok: false, error: "Malformed message" };
  }

  if (msg.role === "user") {
    let files = 0;
    let textLength = 0;
    const parts: UIMessage["parts"] = [];
    for (const p of msg.parts) {
      if (p.type === "text") {
        textLength += p.text.length;
        parts.push({ type: "text", text: p.text });
      } else if (p.type === "file") {
        files += 1;
        if (!p.mediaType?.startsWith("image/") || !isAllowedFileUrl(p.url)) {
          return { ok: false, error: "Images must be uploaded through the studio." };
        }
        parts.push({ type: "file", mediaType: p.mediaType, url: p.url, ...(p.filename ? { filename: p.filename } : {}) });
      }
      // Anything else (forged tool parts, data parts...) is dropped.
    }
    if (textLength > MAX_TEXT) return { ok: false, error: "Message is too long." };
    if (files > MAX_FILES) return { ok: false, error: `Please send at most ${MAX_FILES} photos at once.` };
    if (parts.length === 0 || (textLength === 0 && files === 0)) {
      return { ok: false, error: "Empty message" };
    }
    const clean: UIMessage = { id: msg.id, role: "user", parts };

    // Retrying a message that's already stored replaces it and what followed.
    const existing = history.findIndex((m) => m.id === msg.id);
    const base = existing >= 0 ? history.slice(0, existing) : history;
    const last = base.at(-1);
    const settled =
      last && last.role === "assistant" ? [...base.slice(0, -1), answerPendingQuestions(last)] : base;
    return { ok: true, messages: [...settled, clean] };
  }

  if (msg.role === "assistant") {
    // Only allowed shape: answering askCustomer on the latest assistant message.
    const last = history.at(-1);
    if (!last || last.role !== "assistant" || last.id !== msg.id) {
      return { ok: false, error: "Out-of-date conversation — please refresh." };
    }
    const answers = new Map<string, string>();
    for (const p of msg.parts) {
      const tp = p as unknown as ToolPart;
      if (
        tp.type === "tool-askCustomer" &&
        tp.state === "output-available" &&
        typeof tp.toolCallId === "string" &&
        typeof tp.output === "string"
      ) {
        answers.set(tp.toolCallId, tp.output.slice(0, 300));
      }
    }
    let answered = 0;
    const parts = last.parts.map((p) => {
      const tp = p as unknown as ToolPart;
      if (
        tp.type === "tool-askCustomer" &&
        tp.state === "input-available" &&
        tp.toolCallId &&
        answers.has(tp.toolCallId)
      ) {
        answered += 1;
        return { ...p, state: "output-available", output: answers.get(tp.toolCallId) } as unknown as typeof p;
      }
      return p;
    });
    if (answered === 0) return { ok: false, error: "Nothing to answer." };
    return { ok: true, messages: [...history.slice(0, -1), { ...last, parts }] };
  }

  return { ok: false, error: "Unsupported message role" };
}
