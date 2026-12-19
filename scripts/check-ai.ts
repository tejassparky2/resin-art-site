/**
 * Live check of your AI configuration — run once after adding keys:
 *
 *   npm run check:ai              chat model: exists? tool calling? vision?
 *   npm run check:ai -- --images  + one real quick edit on fal (~$0.004)
 *   npm run check:ai -- --full    + the full two-style preview pipeline (~$0.14)
 *
 * Exits non-zero if anything the studio depends on doesn't work.
 */
import { readFileSync } from "node:fs";
import { loadEnvConfig } from "@next/env";
import { fal } from "@fal-ai/client";
import { generateText, isStepCount, streamText, tool } from "ai";
import { z } from "zod";

loadEnvConfig(process.cwd());
// This script always tests the REAL providers, even if DEMO_MODE is on locally.
delete process.env.DEMO_MODE;

const args = new Set(process.argv.slice(2));
let failed = false;
const ok = (msg: string) => console.log(`  ✓ ${msg}`);
const bad = (msg: string) => {
  failed = true;
  console.log(`  ✗ ${msg}`);
};

async function main() {
  const { FAL_LLM_BASE_URL, languageModel, llmProvider, modelIds } = await import("../lib/ai/model");
  const provider = llmProvider();
  const ids = modelIds();
  console.log(`\nAI provider: ${provider}${ids ? ` (chat: ${ids.chat}, title: ${ids.title})` : ""}`);
  if (provider === "none" || !ids) {
    bad("No key found. Put FAL_KEY=... in .env.local (or your host's environment).");
    return;
  }

  if (provider === "fal") {
    console.log("\n1) Model availability on fal's LLM router");
    const res = await fetch(`${FAL_LLM_BASE_URL}/models`, { headers: { Authorization: `Key ${process.env.FAL_KEY}` } });
    if (res.status === 401 || res.status === 403) {
      bad(`fal rejected the key (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
      return;
    }
    if (!res.ok) {
      // Not every router exposes a model list; the real calls below are the proof.
      console.log(`  - model list not available (HTTP ${res.status}); testing the models directly instead`);
    } else {
      const list = ((await res.json()) as { data?: { id: string }[] }).data?.map((m) => m.id) ?? [];
      for (const [kind, id] of Object.entries(ids)) {
        if (list.includes(id)) ok(`${kind} model "${id}" is available`);
        else bad(`${kind} model "${id}" is NOT listed — set LLM_${kind === "chat" ? "" : "TITLE_"}MODEL to one of the ids below`);
      }
      const claude = list.filter((id) => id.startsWith("anthropic/")).sort();
      if (claude.length) console.log(`     Anthropic models on this router: ${claude.join(", ")}`);
    }
  }

  console.log("\n2) Tool calling (the studio's tools depend on this)");
  try {
    const r = await generateText({
      model: languageModel("chat"),
      tools: {
        lookupPrice: tool({
          description: "Look up the price of a product in rupees.",
          inputSchema: z.object({ product: z.string() }),
          execute: async ({ product }) => ({ product, priceInr: 3999 }),
        }),
      },
      stopWhen: isStepCount(3),
      prompt: "Use the lookupPrice tool to find the price of a solo figurine, then tell me the price in one short sentence.",
    });
    const called = r.steps.some((s) => s.toolCalls.some((c) => c.toolName === "lookupPrice"));
    if (called) ok("model called the tool");
    else bad("model did not call the tool");
    if (/3,?999/.test(r.text)) ok(`used the tool result: "${r.text.trim().slice(0, 120)}"`);
    else bad(`final answer didn't use the tool result: "${r.text.trim().slice(0, 160)}"`);
  } catch (err) {
    bad(`tool call request failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  console.log("\n2b) Streaming with tools (how the studio chat runs)");
  try {
    const result = streamText({
      model: languageModel("chat"),
      tools: {
        lookupPrice: tool({
          description: "Look up the price of a product in rupees.",
          inputSchema: z.object({ product: z.string() }),
          execute: async ({ product }) => ({ product, priceInr: 5499 }),
        }),
      },
      stopWhen: isStepCount(3),
      prompt: "Use the lookupPrice tool for a couple figurine, then state the price in one short sentence.",
    });
    let chunks = 0;
    for await (const part of result.fullStream) {
      if (part.type === "text-delta") chunks += 1;
      if (part.type === "error") throw part.error;
    }
    const steps = await result.steps;
    const called = steps.some((st) => st.toolCalls.some((c) => c.toolName === "lookupPrice"));
    const text = await result.text;
    if (called && /5,?499/.test(text)) ok(`streamed ${chunks} text chunks with a tool call: "${text.trim().slice(0, 100)}"`);
    else bad(`streaming run incomplete (tool called: ${called}; text: "${text.trim().slice(0, 120)}")`);
  } catch (err) {
    bad(`streaming request failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  console.log("\n2c) Title model (names each design chat)");
  try {
    const r = await generateText({
      model: languageModel("title"),
      prompt: "Reply with exactly the two words: title works",
      maxOutputTokens: 20,
    });
    if (/title works/i.test(r.text)) ok(`title model replied: "${r.text.trim()}"`);
    else bad(`title model gave an unexpected reply: "${r.text.trim().slice(0, 80)}"`);
  } catch (err) {
    bad(`title model failed: ${err instanceof Error ? err.message : String(err)} — set LLM_TITLE_MODEL`);
  }

  console.log("\n3) Vision (the assistant looks at customer photos)");
  try {
    const png = readFileSync("tests/fixtures/photo.png");
    const r = await generateText({
      model: languageModel("chat"),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "What colour is the large shape in the lower half of this image? Answer with one colour word." },
            { type: "file", mediaType: "image/png", data: png },
          ],
        },
      ],
    });
    if (/blue/i.test(r.text)) ok(`saw the image correctly ("${r.text.trim()}")`);
    else bad(`unexpected answer about the image: "${r.text.trim().slice(0, 120)}"`);
  } catch (err) {
    bad(`vision request failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (args.has("--images") || args.has("--full")) {
    console.log("\n4) Image generation on fal");
    if (!process.env.FAL_KEY) {
      bad("FAL_KEY missing — image generation needs it.");
      return;
    }
    fal.config({ credentials: process.env.FAL_KEY });
    const blob = new Blob([new Uint8Array(readFileSync("tests/fixtures/photo.png"))], { type: "image/png" });
    try {
      const t = Date.now();
      const res = await fal.subscribe("google/nano-banana-lite/edit", {
        input: { prompt: 'Apply this change: "make the shirt red". DO NOT CHANGE ANYTHING ELSE.', image_urls: [blob], output_format: "png" },
      });
      const url = (res.data as { images: { url: string }[] }).images[0].url;
      ok(`quick edit worked in ${((Date.now() - t) / 1000).toFixed(1)}s → ${url}`);
    } catch (err) {
      bad(`quick edit failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (args.has("--full")) {
      try {
        const t = Date.now();
        const nobg = await fal.subscribe("fal-ai/birefnet/v2", {
          input: { image_url: blob, model: "Portrait", operating_resolution: "1024x1024", output_format: "png" },
        });
        const nobgUrl = (nobg.data as { image: { url: string } }).image.url;
        ok(`background removal worked → ${nobgUrl}`);
        const render = await fal.subscribe("openai/gpt-image-2/edit", {
          input: {
            prompt: "Turn this into a cute stylized 3D figurine with solid colours on a pure white background.",
            image_urls: [nobgUrl],
            quality: "low",
            output_format: "png",
          },
        });
        const renderUrl = (render.data as { images: { url: string }[] }).images[0].url;
        ok(`figurine render worked in ${((Date.now() - t) / 1000).toFixed(1)}s → ${renderUrl}`);
      } catch (err) {
        bad(`preview pipeline failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
}

main()
  .catch((err) => bad(err instanceof Error ? err.message : String(err)))
  .finally(() => {
    console.log(failed ? "\nSome checks FAILED — see above.\n" : "\nAll checks passed.\n");
    process.exit(failed ? 1 : 0);
  });
