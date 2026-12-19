import { describe, expect, it } from "vitest";
import type { LanguageModelV4Prompt } from "@ai-sdk/provider";
import type { AgentContext } from "@/lib/ai/context";
import { imageBudgetExceeded, PREVIEW_CAP, TOTAL_IMAGE_OPS_CAP } from "@/lib/ai/context";
import { planTurn } from "@/lib/ai/demo-model";
import { buildInstructions } from "@/lib/ai/prompt";
import { DEFAULT_SETTINGS } from "@/lib/site-types";

const ctx = (patch: Partial<AgentContext> = {}): AgentContext => ({
  sessionId: "s1",
  customerWhatsapp: "919876543210",
  images: [],
  imageOps: { previews: 0, edits: 0, total: 0 },
  summary: { imageCount: 0 },
  products: [
    {
      id: "solo-figurine",
      name: "Solo figurine",
      tagline: "",
      description: "",
      imageUrl: null,
      images: [],
      sizes: [
        { id: "13cm", label: "Small · 13 cm", priceInr: 3999 },
        { id: "18cm", label: "Large · 18 cm", priceInr: null },
      ],
      aiNotes: "Exactly one person.",
      active: true,
      sortOrder: 1,
    },
  ],
  settings: { ...DEFAULT_SETTINGS },
  policies: [],
  origin: "https://example.com",
  ...patch,
});

describe("buildInstructions", () => {
  it("lists only catalog products and prices, with ids", () => {
    const text = buildInstructions(ctx());
    expect(text).toContain('productId "solo-figurine"');
    expect(text).toContain("[sizeId 13cm]: ₹3,999");
    expect(text).toContain("[sizeId 18cm]: price quoted by the team");
  });

  it("includes the owner's price list for family, pets, big objects and corporate, from the calculator rules", () => {
    const text = buildInstructions(ctx());
    expect(text).toContain("Family / group figurine with 3 people: ₹7,499 (13 cm), ₹8,499 (15 cm), ₹9,499 (18 cm), ₹10,499 (20 cm); each extra person beyond 3: +₹1,500.");
    expect(text).toContain("Pet-only figurine: ₹2,499 (13 cm), ₹3,499 (15 cm), ₹4,499 (18 cm), ₹5,499 (20 cm).");
    expect(text).toContain("any big object (e.g. sitting on a giant hand): ₹5,499 (13 cm), ₹6,499 (15 cm), ₹7,499 (18 cm), ₹8,499 (20 cm).");
    expect(text).toContain("₹2,099 each for 10 or more pieces");
    expect(text).toContain("never add up a price yourself");
    expect(text).not.toContain("bulk/corporate pricing");
  });

  it("the order card works for ghost-catalog pieces, priced on the server", async () => {
    const { tools } = await import("@/lib/ai/tools");
    const context = ctx({ images: [{ id: "img1", url: "/design.png", kind: "generated", label: "family design" }] });
    const run = tools.showOrderCard.execute as unknown as (input: unknown, opts: unknown) => Promise<Record<string, unknown>>;
    const out = await run({ imageId: "img1", productId: "family-figurine-5" }, { context, toolCallId: "t1", messages: [] });
    expect(out.productName).toBe("Family figurine (5 people)");
    expect((out.sizes as { priceInr: number }[]).map((s) => s.priceInr)).toEqual([10499, 11499, 12499, 13499]);
    const bad = await run({ imageId: "img1", productId: "family-figurine-40" }, { context, toolCallId: "t2", messages: [] });
    expect(String(bad.error)).toContain("Unknown productId");

    // The owner's edited price list (Admin → Products → Price list) is what the card charges.
    const edited = ctx({ images: context.images, settings: { ...DEFAULT_SETTINGS, priceList: { ...DEFAULT_SETTINGS.priceList, petBase: 2999 } } });
    const pet = await run({ imageId: "img1", productId: "pet-figurine" }, { context: edited, toolCallId: "t3", messages: [] });
    expect((pet.sizes as { priceInr: number }[]).map((s) => s.priceInr)).toEqual([2999, 3999, 4999, 5999]);
    expect(buildInstructions(edited)).toContain("Pet-only figurine: ₹2,999 (13 cm)");
  });

  it("keychains: the catalog price is the 2.5D keychain; asks 2.5D or 3D first; full 3D costs the same as the figurine (owner, 11 Nov 2026)", async () => {
    const keychain = {
      ...ctx().products[0],
      id: "custom-keychains",
      name: "Custom Keychains",
      sizes: [{ id: "standard", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 599 }],
    };
    const context = ctx({ products: [...ctx().products, keychain], images: [{ id: "img1", url: "/design.png", kind: "generated", label: "design" }] });
    const text = buildInstructions(context);
    expect(text).toContain('The catalog keychain ("custom-keychains") and its price are ONLY for a 2.5D keychain of the design with a black background');
    // Owner, 2 Dec 2026: no "Solo figurine or Keychain?" unless they ask for a keychain or send a keychain photo.
    expect(text).toContain("KEYCHAINS: NEVER bring up a keychain yourself");
    expect(text).toContain("unless the customer asks for a keychain or sends a photo of a keychain");
    expect(text).toContain('options "2.5D keychain (black background)" and "Full 3D keychain"');
    expect(text).toContain(`Full 3D → quote the matching figurine's Small price and call showOrderCard with productId "3d-keychain-" + that figurine's productId (e.g. "3d-keychain-solo-figurine", "3d-keychain-couple-figurine", "3d-keychain-family-figurine-4", "3d-keychain-pet-figurine"); never quote the 2.5D price for it.`);
    // No keychain in the catalog → no keychain rule.
    expect(buildInstructions(ctx())).not.toContain("KEYCHAINS:");

    // The order card prices a full 3D keychain like the figurine's Small size, on the server.
    const { tools } = await import("@/lib/ai/tools");
    const run = tools.showOrderCard.execute as unknown as (input: unknown, opts: unknown) => Promise<Record<string, unknown>>;
    const solo = await run({ imageId: "img1", productId: "3d-keychain-solo-figurine" }, { context, toolCallId: "k1", messages: [] });
    expect(solo.productName).toBe("Full 3D keychain (Solo figurine)");
    expect(solo.sizes).toEqual([{ id: "keychain", label: "Full 3D keychain", priceInr: 3999 }]);
    const family = await run({ imageId: "img1", productId: "3d-keychain-family-figurine-4" }, { context, toolCallId: "k2", messages: [] });
    expect(family.productName).toBe("Full 3D keychain (Family figurine (4 people))");
    expect((family.sizes as { priceInr: number }[])[0].priceInr).toBe(8999); // 3 people ₹7,499 + 1 extra ₹1,500, 13 cm
    // Not a keychain of a keychain, nor an unknown figurine.
    expect(String((await run({ imageId: "img1", productId: "3d-keychain-custom-keychains" }, { context, toolCallId: "k3", messages: [] })).error)).toContain("Unknown productId");
    expect(String((await run({ imageId: "img1", productId: "3d-keychain-nope" }, { context, toolCallId: "k4", messages: [] })).error)).toContain("Unknown productId");
  });

  it("quotes one-piece prices, not the 10+ bulk price, and doesn't ask the product when the photo shows it (2 Dec 2026)", () => {
    const text = buildInstructions(ctx());
    expect(text).toContain("Quote the price for ONE piece");
    expect(text).toContain("never use it as the starting price or the low end of a range");
    expect(text).toContain("one person → the solo figurine");
  });

  it("never states business facts the owner hasn't provided", () => {
    const text = buildInstructions(ctx());
    expect(text).toContain("(no extra facts provided)");
    expect(text).not.toMatch(/ships within|business days|Bangalore/i);
  });

  it("includes owner-provided facts verbatim", () => {
    const text = buildInstructions(ctx({ settings: { ...DEFAULT_SETTINGS, city: "Pune", shippingInfo: "Ships in 5 days." } }));
    expect(text).toContain("Made in / ships from: Pune");
    expect(text).toContain("Production & delivery: Ships in 5 days.");
  });

  it("includes published policies for the assistant to quote", () => {
    const text = buildInstructions(ctx({ policies: [{ title: "Refund & Cancellation Policy", body: "Free cancellation before printing starts." }] }));
    expect(text).toContain("### Refund & Cancellation Policy");
    expect(text).toContain("Free cancellation before printing starts.");
    expect(buildInstructions(ctx())).not.toContain("Store policies");
  });

  it("warns when the catalog is empty", () => {
    expect(buildInstructions(ctx({ products: [] }))).toContain("no products are currently listed");
  });
});

describe("image budget", () => {
  it("caps fresh previews and total image operations per session", () => {
    expect(imageBudgetExceeded(ctx(), "preview")).toBeNull();
    // no WhatsApp number on the chat → no paid images (server-side gate)
    expect(imageBudgetExceeded(ctx({ customerWhatsapp: undefined }), "preview")?.error).toMatch(/WhatsApp number/);
    expect(imageBudgetExceeded(ctx({ customerWhatsapp: undefined }), "edit")).not.toBeNull();
    expect(imageBudgetExceeded(ctx({ imageOps: { previews: PREVIEW_CAP, edits: 0, total: PREVIEW_CAP } }), "preview")).not.toBeNull();
    expect(imageBudgetExceeded(ctx({ imageOps: { previews: PREVIEW_CAP, edits: 0, total: PREVIEW_CAP } }), "edit")).toBeNull();
    expect(imageBudgetExceeded(ctx({ imageOps: { previews: 0, edits: TOTAL_IMAGE_OPS_CAP, total: TOTAL_IMAGE_OPS_CAP } }), "edit")).not.toBeNull();
  });
});

describe("demo model", () => {
  const withPhoto = ctx({ images: [{ id: "u1:0", url: "/api/files/x", kind: "uploaded", label: "customer photo" }] });

  it("creates previews when a photo arrives", () => {
    const prompt: LanguageModelV4Prompt = [
      { role: "user", content: [{ type: "file", mediaType: "image/jpeg", data: { type: "url", url: new URL("https://x/y.jpg") } } as never] },
    ];
    expect(planTurn(prompt, withPhoto).toolCall).toEqual({ name: "createFigurinePreviews", input: { fromImageId: "u1:0" } });
  });

  it("parses the order message into placeOrder", () => {
    const c = ctx({
      images: [{ id: "a1:1", url: "/demo/a.svg", kind: "generated", label: "edited design 3" }],
      summary: { imageCount: 1, designUrl: "/demo/a.svg" },
    });
    const prompt: LanguageModelV4Prompt = [
      {
        role: "user",
        content: [{ type: "text", text: 'Place my order: Solo figurine — Small · 13 cm, base text "Asha", name "Asha K", WhatsApp 9876543210. [product:solo-figurine size:13cm]' }],
      },
    ];
    expect(planTurn(prompt, c).toolCall).toEqual({
      name: "placeOrder",
      input: { imageId: "a1:1", productId: "solo-figurine", sizeId: "13cm", whatsapp: "9876543210", baseText: "Asha", customerName: "Asha K" },
    });
  });

  it("answers pricing questions from the catalog", () => {
    const prompt: LanguageModelV4Prompt = [{ role: "user", content: [{ type: "text", text: "What does it cost?" }] }];
    const plan = planTurn(prompt, ctx());
    expect(plan.text).toContain("from ₹3,999");
    expect(plan.toolCall).toBeUndefined();
  });
});

describe("prompt caching", () => {
  it("splits the instructions into a cacheable stable part and a per-turn tail, losing nothing", async () => {
    const { buildSystemMessages, DYNAMIC_MARKER } = await import("@/lib/ai/prompt");
    const full = buildInstructions(ctx());
    const [stable, tail] = buildSystemMessages(ctx());
    expect(full).toContain(DYNAMIC_MARKER);
    expect(`${stable.content}\n\n${tail.content}`).toBe(full);
    expect(stable.providerOptions?.anthropic).toEqual({ cacheControl: { type: "ephemeral" } });
    expect(tail.content.startsWith("## Current order summary")).toBe(true);
    expect(tail.providerOptions).toBeUndefined();
  });

  it("rewrites Claude requests for OpenRouter caching and leaves other models alone", async () => {
    const { withClaudeCaching } = await import("@/lib/ai/model");
    const body = {
      model: "anthropic/claude-haiku-4.5",
      messages: [
        { role: "system", content: "rules", cache_control: { type: "ephemeral" } },
        { role: "system", content: "tail" },
        { role: "user", content: "hi" },
      ],
    };
    const out = withClaudeCaching(body) as { messages: unknown[]; cache_control: unknown };
    expect(out.cache_control).toEqual({ type: "ephemeral" });
    expect(out.messages[0]).toEqual({ role: "system", content: [{ type: "text", text: "rules", cache_control: { type: "ephemeral" } }] });
    expect(out.messages[1]).toEqual({ role: "system", content: "tail" });
    expect(withClaudeCaching({ ...body, model: "google/gemini-2.5-flash" })).toEqual({ ...body, model: "google/gemini-2.5-flash" });
  });

  it("prices cached reads at 10% and writes at 125% of input", async () => {
    const { llmCostUsd } = await import("@/lib/ai/model");
    // Haiku: $1/M in, $5/M out. 10k input of which 8k read from cache, 1k written.
    const cost = llmCostUsd("anthropic/claude-haiku-4.5", 10_000, 500, { read: 8_000, write: 1_000 });
    expect(cost).toBeCloseTo((1_000 + 800 + 1_250) / 1e6 + 500 * 5e-6, 10);
    expect(llmCostUsd("anthropic/claude-haiku-4.5", 10_000, 0)).toBeCloseTo(0.01, 10);
  });
});
