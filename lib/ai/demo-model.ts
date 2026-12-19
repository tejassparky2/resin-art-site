import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4Content,
  LanguageModelV4Prompt,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import type { AgentContext } from "@/lib/ai/context";
import { formatInr } from "@/lib/utils";
import { startingPrice } from "@/lib/site-types";

/**
 * DEMO_MODE assistant: a small scripted language model that drives the real
 * studio (real tools, real database, real order cards) without any API
 * calls. It exists so the complete flow can be tried and tested end to end
 * before API keys are added. It is never used when DEMO_MODE is off.
 */
type Plan = { text?: string; toolCall?: { name: string; input: Record<string, unknown> } };

function lastUserText(prompt: LanguageModelV4Prompt): string {
  for (let i = prompt.length - 1; i >= 0; i--) {
    const m = prompt[i];
    if (m.role === "user") {
      return m.content
        .filter((p) => p.type === "text")
        .map((p) => (p as { text: string }).text)
        .join(" ");
    }
  }
  return "";
}

function chosenStyle(prompt: LanguageModelV4Prompt): string | null {
  for (let i = prompt.length - 1; i >= 0; i--) {
    const m = prompt[i];
    if (m.role !== "user") continue;
    for (const p of m.content) {
      if (p.type !== "text") continue;
      const match = /go with the (.+?) (?:look|style|option)/i.exec(p.text);
      if (match) return match[1];
    }
  }
  return null;
}

function currentDesignId(ctx: AgentContext, prompt: LanguageModelV4Prompt): string | undefined {
  const generated = ctx.images.filter((i) => i.kind === "generated");
  const style = chosenStyle(prompt);
  if (style) {
    const lastSingle = [...generated].reverse().find((i) => !i.label.includes("("));
    const chosen = [...generated].reverse().find((i) => i.label.includes(`(${style})`));
    // A later single-image edit supersedes the chosen option.
    if (lastSingle && chosen) {
      return generated.indexOf(lastSingle) > generated.indexOf(chosen) ? lastSingle.id : chosen.id;
    }
    return (chosen ?? lastSingle)?.id;
  }
  return generated.at(-1)?.id;
}

function fromText(text: string, hasFile: boolean, ctx: AgentContext, prompt: LanguageModelV4Prompt): Plan {
  const t = text.toLowerCase();
  const photo = ctx.images.filter((i) => i.kind === "uploaded").at(-1);
  const design = currentDesignId(ctx, prompt);

  if (hasFile && photo) {
    return {
      text: "Lovely photo! I'm creating two looks for you now — this takes about 1–2 minutes.",
      toolCall: { name: "createFigurinePreviews", input: { fromImageId: photo.id } },
    };
  }

  if (t.startsWith("place my order")) {
    const product = /\[product:([^\s\]]+)/.exec(text)?.[1];
    const size = /size:([^\s\]]+)/.exec(text)?.[1];
    const whatsapp = /whatsapp\s*([+\d][\d\s-]{8,})/i.exec(text)?.[1] ?? "";
    const baseText = /base text "([^"]*)"/i.exec(text)?.[1];
    const name = /name "([^"]*)"/i.exec(text)?.[1];
    const imageId =
      ctx.images.find((i) => i.url === ctx.summary.designUrl && i.kind === "generated")?.id ?? design;
    return {
      toolCall: {
        name: "placeOrder",
        input: {
          imageId,
          productId: product,
          sizeId: size,
          whatsapp,
          ...(baseText ? { baseText } : {}),
          ...(name ? { customerName: name } : {}),
        },
      },
    };
  }

  if (/go with the/.test(t) && design) {
    return {
      text: "Great choice — that one's going to look amazing on a shelf!",
      toolCall: {
        name: "askCustomer",
        input: {
          question: "Shall we order this design, or tweak something first?",
          options: ["Order this design", "Tweak it first"],
        },
      },
    };
  }

  if (/(human|person|someone|team|call me)/.test(t)) {
    return {
      text: "Of course — I'll bring in our team.",
      toolCall: { name: "requestHuman", input: { reason: text.slice(0, 200) } },
    };
  }

  if (design && /(order|keep|love|perfect|buy)/.test(t)) {
    const product = ctx.products[0];
    if (!product) return { text: "Our catalog is being updated — let me connect you with the team." };
    return {
      toolCall: { name: "showOrderCard", input: { imageId: design, productId: product.id, fullBodySemiRealistic: false } },
    };
  }

  if (design && /(tweak|revise|change|edit)/.test(t) && text.length < 40) {
    return { text: "Sure! What would you like to change — outfit colour, hairstyle, expression or an accessory?" };
  }

  if (design && t.trim().length > 0 && !/(price|cost|how much)/.test(t)) {
    return {
      text: "On it — this only takes a few seconds.",
      toolCall: { name: "quickEdit", input: { targetImageId: design, instruction: text.slice(0, 300) } },
    };
  }

  if (/(price|cost|how much)/.test(t)) {
    const lines = ctx.products.map((p) => {
      const from = startingPrice(p);
      return `- **${p.name}** — ${from ? `from ${formatInr(from)}` : "quoted by our team"}`;
    });
    return {
      text: `Here's what we make:\n\n${lines.join("\n")}\n\nUpload a photo and I'll show you a free preview!`,
    };
  }

  return {
    text: "Hi! 👋 Upload a clear photo (or a design you already have) and I'll create free figurine previews for you in a couple of minutes.",
  };
}

function afterTool(toolName: string, output: unknown, ctx: AgentContext, prompt: LanguageModelV4Prompt): Plan {
  const value = (output ?? {}) as Record<string, unknown>;
  if (value.error) return { text: `Sorry — ${String(value.error)}` };
  switch (toolName) {
    case "askCustomer":
      return fromText(String(output ?? ""), false, ctx, prompt);
    case "createFigurinePreviews":
      return {
        text: "Here are your two looks! The stylized one is our favourite — tap the one you like, or tell me what to change.",
      };
    case "createSemiRealisticFullBody":
      return { text: "Here's your full-length semi-realistic figurine. We recommend 18 or 20 cm so the face keeps its detail; 15 cm is the smallest. Keep it, or tell me what to change." };
    case "quickEdit":
    case "restyleImage":
    case "makePrintReady":
      return { text: "Here's the updated design. Keep it, or tell me what else to change." };
    case "showOrderCard":
      return { text: "Pick your size, add text for the base if you like, and place your order when you're ready." };
    case "placeOrder":
      return {
        text: value.paymentUrl
          ? "Your order is in! 🎉 You can pay securely right away with the button, or our team will reach out on WhatsApp."
          : "Your order is in! 🎉 Our team will contact you on WhatsApp to confirm the details and payment.",
      };
    case "requestHuman":
      return { text: "Done — our team has your design and will reach out. You can also message us right away with the button." };
    default:
      return { text: "Noted!" };
  }
}

function toolResultValue(output: unknown): unknown {
  const o = output as { type?: string; value?: unknown };
  return o && typeof o === "object" && "value" in o ? o.value : output;
}

export function planTurn(prompt: LanguageModelV4Prompt, ctx: AgentContext): Plan {
  const last = prompt[prompt.length - 1];
  if (last?.role === "tool") {
    const results = last.content.filter((p) => p.type === "tool-result");
    const r = results.at(-1) as { toolName: string; output: unknown } | undefined;
    if (r) return afterTool(r.toolName, toolResultValue(r.output), ctx, prompt);
  }
  if (last?.role === "user") {
    const hasFile = last.content.some((p) => p.type === "file");
    return fromText(lastUserText(prompt), hasFile, ctx, prompt);
  }
  return { text: "How can I help with your design?" };
}

const usage = {
  inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 0, text: 0, reasoning: 0 },
};

export function createDemoModel(ctx: AgentContext): LanguageModelV4 {
  let n = 0;
  const callId = () => `demo_${Date.now().toString(36)}_${(n++).toString(36)}`;
  return {
    specificationVersion: "v4",
    provider: "demo",
    modelId: "studio-demo",
    supportedUrls: {},
    async doGenerate(options: LanguageModelV4CallOptions) {
      const plan = planTurn(options.prompt, ctx);
      const content: LanguageModelV4Content[] = [];
      if (plan.text) content.push({ type: "text", text: plan.text });
      if (plan.toolCall) {
        content.push({
          type: "tool-call",
          toolCallId: callId(),
          toolName: plan.toolCall.name,
          input: JSON.stringify(plan.toolCall.input),
        });
      }
      return {
        content,
        finishReason: { unified: plan.toolCall ? "tool-calls" : "stop", raw: undefined },
        usage,
        warnings: [],
      };
    },
    async doStream(options: LanguageModelV4CallOptions) {
      const plan = planTurn(options.prompt, ctx);
      const parts: LanguageModelV4StreamPart[] = [{ type: "stream-start", warnings: [] }];
      if (plan.text) {
        parts.push({ type: "text-start", id: "t0" });
        // Word-sized deltas so the UI streams naturally.
        for (const word of plan.text.match(/\S+\s*/g) ?? []) {
          parts.push({ type: "text-delta", id: "t0", delta: word });
        }
        parts.push({ type: "text-end", id: "t0" });
      }
      if (plan.toolCall) {
        parts.push({
          type: "tool-call",
          toolCallId: callId(),
          toolName: plan.toolCall.name,
          input: JSON.stringify(plan.toolCall.input),
        });
      }
      parts.push({
        type: "finish",
        usage,
        finishReason: { unified: plan.toolCall ? "tool-calls" : "stop", raw: undefined },
      });
      const stream = new ReadableStream<LanguageModelV4StreamPart>({
        async start(controller) {
          for (const p of parts) {
            controller.enqueue(p);
            if (p.type === "text-delta") await new Promise((r) => setTimeout(r, 12));
          }
          controller.close();
        },
      });
      return { stream };
    },
  };
}
