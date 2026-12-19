import { isStudioBlocked, STUDIO_BLOCKED_MESSAGE } from "@/lib/studio-block";
import { after } from "next/server";
import {
  createAgentUIStream,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type UIMessage,
} from "ai";
import { studioAgent } from "@/lib/ai/agent";
import type { AgentContext } from "@/lib/ai/context";
import { llmCostUsd, llmProvider, modelIds } from "@/lib/ai/model";
import { generateAndSaveTitle } from "@/lib/ai/title";
import { mergeIncomingMessage } from "@/lib/chat-merge";
import { getPublishedPolicies, listProducts, getSettings } from "@/lib/data/site";
import {
  claimSession,
  getSession,
  loadMessages,
  recordUsage,
  saveMessages,
  setActiveTurn,
} from "@/lib/data/sessions";
import { notifyOwner } from "@/lib/alerts";
import { errStr, log } from "@/lib/log";
import { getOwnerId, getResolvedAttribution } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { siteOrigin } from "@/lib/site-url";
import { fileIdFromUrl, loadFile } from "@/lib/storage";
import { describeSource } from "@/lib/attribution";
import { forModel, messageText, teamModeActive } from "@/lib/team-chat";
import { UUID_RE } from "@/lib/utils";
import { visionCopy } from "@/lib/ai/vision-image";
import { countImageOps, deriveOrderSummary, deriveWorkspace } from "@/lib/workspace";

// Preview generation (background removal + two image renders) takes 1-2 min.
export const maxDuration = 300;

/** The model needs image bytes; our /api/files URLs are relative and private. */
async function withInlineImages(messages: UIMessage[]): Promise<UIMessage[]> {
  return Promise.all(
    messages.map(async (m) => {
      if (m.role !== "user" || !m.parts.some((p) => p.type === "file")) return m;
      const parts = await Promise.all(
        m.parts.map(async (p) => {
          if (p.type !== "file") return p;
          const id = fileIdFromUrl(p.url);
          const file = id ? await loadFile(id) : null;
          if (!file) return { type: "text" as const, text: "(an image that is no longer available)" };
          const small = await visionCopy(file.data, file.mediaType);
          return { ...p, mediaType: small.mediaType, url: `data:${small.mediaType};base64,${small.data.toString("base64")}` };
        }),
      );
      return { ...m, parts };
    }),
  );
}

export async function POST(req: Request) {
  if (llmProvider() === "none") {
    return Response.json(
      { error: "The design studio isn't configured yet (no AI key). Please contact us directly." },
      { status: 503 },
    );
  }

  const ip = clientIp(req);
  const limited = await rateLimit(`chat:${ip}`, 30, 10 * 60);
  if (!limited.ok) {
    return Response.json(
      { error: "You're sending messages quickly — please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }

  let body: { id?: unknown; message?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const sessionId = typeof body.id === "string" ? body.id : "";
  if (!UUID_RE.test(sessionId)) return Response.json({ error: "Invalid session" }, { status: 400 });

  const ownerId = await getOwnerId();
  if (!ownerId) return Response.json({ error: "Please enable cookies to use the studio." }, { status: 403 });
  if (await isStudioBlocked(ownerId)) return Response.json({ error: STUDIO_BLOCKED_MESSAGE }, { status: 403 });
  if (!(await claimSession(sessionId, ownerId, await getResolvedAttribution()))) {
    return Response.json(
      { error: "This design belongs to another browser. Start your own design to continue." },
      { status: 403 },
    );
  }

  const history = await loadMessages(sessionId);
  // Validate uploads: only images stored through /api/upload may be sent.
  const referenced = new Set<string>();
  const merged = mergeIncomingMessage(history, body.message, (url) => {
    const id = fileIdFromUrl(url);
    if (id) referenced.add(id);
    return Boolean(id);
  });
  if (!merged.ok) return Response.json({ error: merged.error }, { status: 400 });
  for (const id of referenced) {
    if (!(await loadFile(id))) return Response.json({ error: "Uploaded image not found" }, { status: 400 });
  }
  const messages = merged.messages;

  // Persist the incoming turn first so a customer's message is never lost.
  await saveMessages(sessionId, messages);

  // The owner is talking to this customer in the chat: the AI waits, and the
  // owner hears about the reply on Telegram (Admin opens the chat to answer).
  if (teamModeActive(messages)) {
    const said = messages.at(-1);
    if (said?.role === "user") {
      const s = await getSession(sessionId);
      void notifyOwner({
        type: "chat_reply",
        sessionId,
        text: messageText(said).slice(0, 300),
        photos: said.parts.filter((p) => p.type === "file").length,
        whatsapp: s?.customerWhatsapp ?? null,
        customerName: s?.customerName ?? null,
        source: describeSource(s?.attribution),
      });
    }
    return createUIMessageStreamResponse({ stream: createUIMessageStream({ execute: () => {} }) });
  }

  await setActiveTurn(sessionId, true);

  const userMessages = messages.filter((m) => m.role === "user");
  if (userMessages.length === 1 && body.message && (body.message as UIMessage).role === "user") {
    after(() => generateAndSaveTitle(sessionId, userMessages[0]));
  }

  const [settings, products, session, policies] = await Promise.all([
    getSettings(),
    listProducts(),
    getSession(sessionId),
    getPublishedPolicies(),
  ]);
  const context: AgentContext = {
    sessionId,
    images: deriveWorkspace(messages),
    imageOps: countImageOps(messages),
    summary: deriveOrderSummary(messages),
    products,
    settings,
    policies: policies.map((p) => ({ title: p.title, body: p.body })),
    customerWhatsapp: session?.customerWhatsapp ?? undefined,
    customerName: session?.customerName ?? undefined,
    customerIp: ip === "local" ? undefined : ip,
    origin: siteOrigin(req),
  };

  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const onError = (err: unknown) => {
    log("error", "chat_stream_error", { sessionId, err: errStr(err) });
    return "Something went wrong on our side. Please try again in a moment.";
  };

  let finishTurn!: () => void;
  const turnDone = new Promise<void>((resolve) => (finishTurn = resolve));
  // Keep the function alive until the turn is saved, even if the browser
  // disconnects (mobile browsers drop connections when backgrounded).
  after(() => turnDone);

  let persisted = false;
  const persist = async (response: UIMessage | undefined, isContinuation: boolean) => {
    if (persisted) return;
    persisted = true;
    try {
      if (response) {
        const final = isContinuation ? [...messages.slice(0, -1), response] : [...messages, response];
        await saveMessages(sessionId, final);
      }
      const chatModel = modelIds()?.chat ?? "demo";
      await recordUsage(sessionId, usage.input, usage.output, llmCostUsd(chatModel, usage.input, usage.output, { read: usage.cacheRead, write: usage.cacheWrite }));
    } catch (err) {
      log("error", "save_failed", { sessionId, err: errStr(err) });
    } finally {
      await setActiveTurn(sessionId, false).catch(() => {});
      finishTurn();
    }
  };

  let agentStream: Awaited<ReturnType<typeof createAgentUIStream>>;
  try {
    agentStream = await createAgentUIStream({
      agent: studioAgent,
      uiMessages: await withInlineImages(forModel(messages)),
      options: context,
      generateMessageId: () => crypto.randomUUID(),
      onStepEnd: (step) => {
        usage.input += step.usage.inputTokens ?? 0;
        usage.output += step.usage.outputTokens ?? 0;
        usage.cacheRead += step.usage.inputTokenDetails?.cacheReadTokens ?? 0;
        usage.cacheWrite += step.usage.inputTokenDetails?.cacheWriteTokens ?? 0;
      },
      onEnd: ({ responseMessage, isContinuation }) => persist(responseMessage, isContinuation),
      onError,
    });
  } catch (err) {
    await persist(undefined, false);
    log("error", "agent_start_failed", { sessionId, err: errStr(err) });
    return Response.json({ error: "The studio assistant is unavailable right now. Please try again." }, { status: 502 });
  }

  // Image tools run for up to ~2 minutes with no output; a heartbeat keeps
  // idle mobile connections from being dropped. Transient: never stored.
  const stream = createUIMessageStream({
    onError,
    execute: async ({ writer }) => {
      const heartbeat = setInterval(() => {
        writer.write({ type: "data-heartbeat", data: null, transient: true });
      }, 10_000);
      try {
        // Consume fully even if the client went away, so the turn completes
        // and is persisted (writes to a closed stream are ignored).
        for await (const chunk of agentStream) writer.write(chunk);
      } finally {
        clearInterval(heartbeat);
        // Safety net: if the SDK never reported the end of the turn (e.g. a
        // provider error), don't leave the session marked as busy.
        setTimeout(() => {
          if (!persisted) void persist(undefined, false);
        }, 15_000);
      }
    },
  });

  return createUIMessageStreamResponse({ stream });
}
