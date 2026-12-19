import { beforeEach, describe, expect, it, vi } from "vitest";

// Images on the trust's OpenAI API credits first, fal only as the backup (owner, 8 Dec 2026).
// No background-removal pass and quick edits on OpenAI too (owner, 15 Dec 2026).

const falSubscribe = vi.fn(async (endpoint: string) => {
  if (endpoint === "fal-ai/birefnet/v2") return { data: { image: { url: "https://fal.media/nobg.png" } } };
  return { data: { images: [{ url: `https://fal.media/${endpoint.replace(/\W+/g, "-")}.png` }] } };
});
vi.mock("@fal-ai/client", () => ({ fal: { config: vi.fn(), subscribe: (e: string) => falSubscribe(e) } }));

const recorded: { provider: string; usd: number }[] = [];
vi.mock("@/lib/data/sessions", () => ({
  recordImageUsage: vi.fn(async (_s: string, provider: string, usd: number) => void recorded.push({ provider, usd })),
}));

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
vi.mock("@/lib/storage", () => ({
  readImage: vi.fn(async () => ({ data: PNG, mediaType: "image/png" })),
  persistRemoteImage: vi.fn(async (url: string) => (url.startsWith("data:") ? "/api/files/from-openai" : "/api/files/from-fal")),
}));

const { createPreviews, quickEdit } = await import("@/lib/ai/render");
const { imageCostUsd } = await import("@/lib/ai/openai-image");

const okBody = {
  data: [{ b64_json: PNG.toString("base64") }],
  usage: { input_tokens: 1500, output_tokens: 1000, input_tokens_details: { image_tokens: 1000, text_tokens: 500 } },
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  recorded.length = 0;
  falSubscribe.mockClear();
  process.env.FAL_KEY = "fal-test";
  process.env.OPENAI_API_KEY = "sk-test";
  delete process.env.IMAGE_PROVIDER;
  delete process.env.DEMO_MODE;
});

describe("quick edits on OpenAI", () => {
  it("a quick edit goes to OpenAI with the target and the references, medium quality, output shaped like the target", async () => {
    const calls: { quality: string; size: string; images: number; prompt: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body));
      calls.push({ quality: b.quality, size: b.size, images: b.images.length, prompt: b.prompt });
      return reply(200, okBody);
    }));
    const out = await quickEdit("/api/files/a", ["/api/files/photo"], "move him a little to the left", "s5");
    expect(out).toBe("/api/files/from-openai");
    expect(calls).toEqual([{ quality: "medium", size: "auto", images: 2, prompt: expect.stringContaining("move him a little to the left") }]);
    expect(falSubscribe).not.toHaveBeenCalled();
    expect(recorded).toEqual([expect.objectContaining({ provider: "openai" })]);
    vi.unstubAllGlobals();
  });
});

describe("design previews on OpenAI credits, fal as backup", () => {
  it("makes every gpt-image-2 pass at OpenAI with model gpt-image-2 from the photo itself; nothing goes to fal", async () => {
    const calls: { model: string; quality: string; size: string; images: number }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body));
      calls.push({ model: b.model, quality: b.quality, size: b.size, images: b.images.length });
      expect(b.images[0].image_url).toMatch(/^(https:|data:image\/png;base64,)/);
      return reply(200, okBody);
    }));
    const out = await createPreviews("/api/files/photo", "s1");
    expect(out).toEqual(["/api/files/from-openai", "/api/files/from-openai"]);
    expect(calls.map((c) => c.quality).sort()).toEqual(["low", "medium", "medium"]);
    expect(calls.every((c) => c.model === "gpt-image-2")).toBe(true);
    expect(calls.find((c) => c.size === "1024x1024")).toBeTruthy(); // the bust's square canvas
    expect(falSubscribe).not.toHaveBeenCalled();
    expect(recorded.filter((r) => r.provider === "openai")).toHaveLength(3);
    expect(recorded.some((r) => r.provider === "fal")).toBe(false);
    vi.unstubAllGlobals();
  });

  it("when the month's credit is used up (429), the image is made on fal and OpenAI is skipped for a while", async () => {
    const fetchMock = vi.fn(async () => reply(429, { error: { code: "insufficient_quota", message: "You exceeded your current quota" } }));
    vi.stubGlobal("fetch", fetchMock);
    const first = await quickEdit("/api/files/a", [], "x", "s2"); // OpenAI says no credit: nano on fal
    expect(first).toBe("/api/files/from-fal");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(falSubscribe.mock.calls.map((c) => c[0])).toEqual(["google/nano-banana-lite/edit"]);
    const [pixar, bust] = await createPreviews("/api/files/photo", "s3");
    expect([pixar, bust]).toEqual(["/api/files/from-fal", "/api/files/from-fal"]);
    const triedBeforePause = fetchMock.mock.calls.length;
    expect(triedBeforePause).toBe(1); // paused after the quick edit's 429
    await createPreviews("/api/files/photo", "s4");
    expect(fetchMock.mock.calls.length).toBe(triedBeforePause); // paused: straight to fal
    expect(recorded.some((r) => r.provider === "fal" && r.usd > 0)).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe("cost of an OpenAI image", () => {
  it("image input $8/M, text input $5/M, output $30/M", () => {
    expect(imageCostUsd(okBody.usage)).toBeCloseTo(1000 * 8e-6 + 500 * 5e-6 + 1000 * 30e-6, 8);
    expect(imageCostUsd(undefined)).toBe(0);
  });
});
