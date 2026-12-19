import "server-only";

/**
 * gpt-image-2 edits straight from OpenAI, paid by the trust's ChatGPT Business API
 * credits ($20 a month; owner, 8 Dec 2026). The same model fal runs for us, so the
 * prompts and look stay the same; fal is only the backup (lib/ai/render.ts).
 *
 * The account is prepaid with no card, so it can never go below zero: when the
 * month's credit is used up OpenAI answers 429 and every image goes to fal until
 * the cool-down below ends.
 *
 * OPENAI_API_KEY turns it on; IMAGE_PROVIDER=fal turns it off without removing the key.
 * OPENAI_IMAGE_MODEL overrides the model (default gpt-image-2, as on fal).
 */

const ENDPOINT = "https://api.openai.com/v1/images/edits";
const TIMEOUT_MS = 240_000;
/** After "no credit left", skip OpenAI for this long instead of trying (and waiting) on every image. */
const NO_CREDIT_PAUSE_MS = 60 * 60 * 1000;

// gpt-image-2 per token (OpenAI pricing, Dec 2026): image input $8/M, text input $5/M, image output $30/M.
const USD = { imageIn: 8e-6, textIn: 5e-6, out: 30e-6 } as const;

let pausedUntil = 0;

export function openaiImagesOn(): boolean {
  return Boolean(process.env.OPENAI_API_KEY) && process.env.IMAGE_PROVIDER !== "fal" && Date.now() >= pausedUntil;
}

/** A refusal that fal (same model, same moderation) would refuse too: don't retry it there. */
export class ImageRefusedError extends Error {}

export type OpenAiImageInput = { data: Buffer; mediaType: string } | string;

type Usage = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { image_tokens?: number; text_tokens?: number };
};

export function imageCostUsd(u: Usage | undefined): number {
  if (!u) return 0;
  const imageIn = u.input_tokens_details?.image_tokens ?? 0;
  const textIn = u.input_tokens_details?.text_tokens ?? Math.max(0, (u.input_tokens ?? 0) - imageIn);
  return imageIn * USD.imageIn + textIn * USD.textIn + (u.output_tokens ?? 0) * USD.out;
}

function asImageUrl(img: OpenAiImageInput): string {
  if (typeof img === "string") return img; // https (fal CDN) or a data: URL from an earlier pass
  return `data:${img.mediaType || "image/png"};base64,${img.data.toString("base64")}`;
}

/**
 * One gpt-image-2 edit. Returns the PNG and what it used of the credit.
 * Throws ImageRefusedError on a moderation refusal, any other Error on a failure
 * (no credit, rate limit, outage, timeout) so the caller can use fal instead.
 */
export async function openaiImageEdit(
  images: OpenAiImageInput[],
  prompt: string,
  quality: "low" | "medium" | "high",
  size?: { width: number; height: number },
): Promise<{ png: Buffer; usd: number; inputTokens: number; outputTokens: number }> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2",
      images: images.map((img) => ({ image_url: asImageUrl(img) })),
      prompt,
      quality,
      size: size ? `${size.width}x${size.height}` : "auto",
      output_format: "png",
      n: 1,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as {
    data?: { b64_json?: string }[];
    usage?: Usage;
    error?: { code?: string; type?: string; message?: string };
  } | null;
  if (!res.ok) {
    const code = body?.error?.code ?? body?.error?.type ?? "";
    if (res.status === 400 && /moderation|safety|content_policy/i.test(code)) {
      throw new ImageRefusedError("The image request was refused by the safety check.");
    }
    if (res.status === 429 && /quota|credit|billing/i.test(`${code} ${body?.error?.message ?? ""}`)) {
      pausedUntil = Date.now() + NO_CREDIT_PAUSE_MS;
    }
    throw new Error(`OpenAI image edit failed (${res.status} ${code || "error"})`);
  }
  const b64 = body?.data?.[0]?.b64_json;
  if (!b64) throw new Error("OpenAI image edit returned no image");
  return {
    png: Buffer.from(b64, "base64"),
    usd: imageCostUsd(body?.usage),
    inputTokens: body?.usage?.input_tokens ?? 0,
    outputTokens: body?.usage?.output_tokens ?? 0,
  };
}
