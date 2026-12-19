import "server-only";
import { fal } from "@fal-ai/client";
import { readImage, persistRemoteImage } from "@/lib/storage";
import { recordImageUsage } from "@/lib/data/sessions";
import { FAL_USD } from "@/lib/ai/costs";
import { ImageRefusedError, openaiImageEdit, openaiImagesOn } from "@/lib/ai/openai-image";

/**
 * Image pipelines on fal.ai — the same models, steps and prompts as the
 * Everything3D Studio (studio/lib/render.ts). Keep every prompt string below
 * identical to the studio's; change them there first.
 *
 * One customer photo (sent as it is: no background-removal pass since 15 Dec 2026,
 * owner: "removing bg is not need" — every prompt already asks for a pure white background):
 *   1. signature figurine: gpt-image-2 edit, medium, pixarPrompt()
 *   2. proportion fix on step 1, always: gpt-image-2 edit, low, proportionFixPrompt()
 *   3. in parallel from the photo: semi-realistic bust, gpt-image-2 edit, medium,
 *      1024x1024, realisticPrompt() (no proportion fix)
 * Small local edits use gpt-image-2 edit with editPrompt() (owner, 15 Dec 2026: on
 * ChatGPT, not fal; google/nano-banana-lite/edit on fal only if OpenAI fails); whole-image
 * changes use gpt-image-2 edit with fullEditPrompt(); outside designs are made
 * printable with MAKE_PRINTABLE_PROMPT.
 *
 * Every image goes straight to OpenAI first when OPENAI_API_KEY is set
 * (the trust's ChatGPT Business API credits, owner 8 Dec 2026; lib/ai/openai-image.ts),
 * and to fal only if OpenAI fails or the month's credit is used up. Same model,
 * same prompts. Each call is logged in ai_usage with its provider, so Profit
 * counts only what fal charges.
 *
 * Every generated image is copied into our own storage, so designs never
 * depend on a third-party CDN link staying alive.
 *
 * DEMO_MODE=true swaps every call for bundled sample art (no fal usage) so
 * the whole studio can be tried and tested without API keys.
 */

export function demoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export function imagesConfigured(): boolean {
  return demoMode() || Boolean(process.env.FAL_KEY);
}

let configured = false;
function ensureFal() {
  if (!process.env.FAL_KEY) {
    throw new Error("Image generation is not configured (FAL_KEY missing).");
  }
  if (!configured) {
    fal.config({ credentials: process.env.FAL_KEY });
    configured = true;
  }
}

// Facial hair is printed as a raised filament volume in one colour, so stubble /
// five o'clock shadow (a skin-tone tint or speckle) has no printable form. The
// render must commit to clean-shaven or a beard so the approved concept matches
// what can actually be printed. The beard's sculpted strand texture DOES print
// (it's geometry) — only its colour has to be solid, so never ask for a smooth
// blob. Shared by every render prompt below.
const FACIAL_HAIR = `Facial hair must be either clean-shaven OR a beard/moustache sculpted as a raised 3D volume — never stubble, five o'clock shadow, scruff, or a darker tint/speckle painted on the jaw. Light stubble in the photo becomes clean-shaven smooth skin; heavy stubble or a short beard becomes a short beard volume. Keep the beard's sculpted strand and clump texture carved into the surface, but paint the whole beard ONE solid color with a crisp color edge against the skin.`;

// Source of truth for the pixar + proportion_fix prompts: figurines/scripts/generate_render.py
// copies them verbatim, so change them here and then copy them there. The pixar prompt is split
// at its pose clause: by default the render re-stages everyone into the proven
// "simple standing pose", but when the customer wants the photo's own pose kept
// (hugs, pet in lap, ...) that clause is swapped for pose-lock text — the render
// must read as a re-skin of the photo, not a re-staging.
const PIXAR_BASE = `Priority: the figurine must be immediately recognizable as the person in the source images
Transform the subject into a DreamWorks-style 3D figurine that clearly reads as a stylized animated character (not a real person). Use bold, playful proportions with an oversized head (~45–50% of the figure's height) and a compact, sturdy body with a cohesive DreamWorks silhouette. Ensure strong visual resemblance to the character(s) in the source image by faithfully matching key facial features, hairstyle, proportions, and overall likeness, while maintaining DreamWorks-style stylization. Preserve the subject's recognizable facial identity while exaggerating expressiveness: large animated eyes, thick brows, a simplified rounded nose, and a warm smile. Render clean 3D surfaces with flat colors—smooth skin with no pores and no lifelike skin texture. Keep facial planes soft, rounded, and lively. Model hair and any facial hair as stylized sculpted volumes with clear shape separation, keeping carved strand and clump texture in the surface, each painted in one solid color. ${FACIAL_HAIR} Keep all geometry solid and 3D-printable. For sarees and dresses, use a single color in the clothing. If relevant, add a golden/silver border but no other pattern. Present the figurine full-length on a pure white background. No base/platform/stand, no text, no logos, no names. use solid colored clothes no pattern or text.`;

export const PROMPTS = {
  pixar: `${PIXAR_BASE} simple standing pose`,
  proportion_fix: `now try changing the proportions - head should be larger about 40% of image, and body smaller. DO NOT CHANGE ANYTHING ELSE`,
} as const;

/**
 * Pixar render prompt, optionally locked to the source photo's pose.
 * `preservePose` is a per-image description written by the agent from looking
 * at the photo (who's where, the embrace, accessories) — specific text keeps
 * the model from dropping or reinventing those details.
 */
export function pixarPrompt(preservePose?: string): string {
  if (!preservePose) return PROMPTS.pixar;
  return `${PIXAR_BASE} Keep the EXACT same pose, positioning and composition as in the source image — this is a restyle, not a re-pose: ${preservePose}. Do not re-stage, separate, or straighten the subjects into a standing pose.`;
}

/**
 * Proportion-fix prompt. The default wording ("head should be larger") is the
 * step most likely to break a multi-subject pose — it can balloon a pet's head
 * or shift the composition — so when a pose is preserved it is scoped to human
 * heads only, with the pose restated.
 */
export function proportionFixPrompt(preservePose?: string): string {
  if (!preservePose) return PROMPTS.proportion_fix;
  return `now try changing the proportions - ONLY enlarge each person's head to about 40% of their figure and make their body smaller. Keep any pets/animals completely natural and unchanged. Keep the exact same pose and composition (${preservePose}). DO NOT CHANGE ANYTHING ELSE`;
}

/**
 * Manufacturing constraints for a 3D-printable model. Appended server-side to
 * every create / edit / make-printable call so the model can never drop them,
 * regardless of what the customer or agent asks for. (The agent also knows
 * these — see the chat system prompt — so it can guide the customer, but
 * enforcement lives here.)
 */
export const PRINTABILITY = `The result must be 3D-printable, which means:
- COLOR must be solid: each region (skin, hair, beard, each garment, each prop) is ONE uniform color — no gradients, painted patterns, multi-tone speckle, or photographic texture. Lighting and shadows from the sculpted shape are fine.
- SHAPE keeps its sculpted detail: hair and beard strands/clumps, knit ribbing, fabric folds, quilting, seams, and surface relief on props stay carved into the geometry. Do NOT smooth or flatten sculpted texture — only the color must be uniform.
- A limited palette: at most 5 distinct colors across the whole figure.
- Clothing must be solid colors only (one color per garment; a plain golden or silver border is allowed, but no printed patterns, prints, or text).
- Plain pure white background.
- No base, platform, or stand.
- No transparent or glass materials — render everything as solid, opaque material.
- No text, logos, names, or writing anywhere on the figure.
- ${FACIAL_HAIR}`;

// The realistic style is always a BUST. At print size a full-length realistic
// figure leaves the face too small to hold its detail, while a bust gives the
// face most of the height. The bust ends in a flat cut so it stands on the base
// composed in the UI (no plinth: a plinth must never reach the 3D model). It is
// also told to stay painted, because "bust" on its own pulls the model toward a
// one-colour marble or bronze statue.
const REALISTIC_BASE = `Make this a recognizable 3D-printable bust figurine.
Frame it as a bust: head, neck, shoulders and upper chest only, ending in a clean, flat, horizontal cut at mid-chest. No legs and no full body. The bust faces the viewer and is centered. Zoom out so empty white space, about a tenth of the image width, separates each outer shoulder from the image edge: the shoulders must never touch or be cut by the edges of the image. Within that margin, make it as large as possible so the faces are large and their detail stays sharp.
If there are several people, make them one combined bust, side by side with shoulders touching or overlapping so it is a single connected piece.
Preserve each person's facial identity, hairstyle, outfit (neckline, collar, jacket, saree drape), relative positioning, and overall likeness. Keep natural human proportions and do not enlarge the head.
Use simplified solid forms and solid colors only (one uniform color per region), with no painted details, gradients, or photographic skin texture. Keep sculpted surface texture such as hair and beard strands and fabric folds in the shape — only the color must be uniform.
Manufacturing priority: never reproduce clothing patterns, prints, stripes, or small decorative details. Replace patterned clothing with its dominant solid color and use one solid color per garment.
Slightly exaggerate facial features, but not too much — only enough to preserve likeness in a physical figurine.
Use at most 5 distinct colors across the whole figurine.
${FACIAL_HAIR}
Use a pure white background. No plinth, pedestal, base, platform, stand, text, logos, names, or writing.
The result should look like a semi-realistic, fully painted sculpted bust in solid colors. It must not look like a photograph, a Pixar or cartoon character, or a single-color marble, stone, or bronze statue.`;

/** Semi-realistic bust shown alongside the signature (full-length) Pixar style. */
export function realisticPrompt(preservePose?: string): string {
  if (!preservePose) return REALISTIC_BASE;
  return `${REALISTIC_BASE}\nKeep this exact pose and composition within the bust framing: ${preservePose}. The bust framing always wins over the pose description: show every person only from the head to mid-chest, and leave out anything in the description that is lower down (kneeling, legs, knees, shorts, socks, shoes, feet). A child or pet standing beside an adult is also shown head to chest, at the same cut. Only something held against the chest or sitting on a lap, just below the cut, may extend the bust down slightly so it is not cut in half. Never turn the bust into a full-length or half-length figure.`;
}

/**
 * Semi-realistic FULL-BODY figurine (owner, 7 Dec 2026). Never a default: only
 * when the customer asks for a realistic full-length piece. At print size the
 * face needs room, so it is sold at 15 cm or larger, 18 or 20 cm recommended
 * (lib/ai/full-body.ts); at 13 cm the customer gets the bust or the stylized figurine instead.
 * Same printability rules as every other render, plus a matte PLA look.
 */
const REALISTIC_FULL_BODY_BASE = `Make this a recognizable 3D-printable semi-realistic FULL-BODY figurine, standing, from head to feet, fully in frame with a little white space around it.
If there are several people, make them one connected piece, standing side by side and touching.
Preserve each person's facial identity, hairstyle, glasses, outfit (neckline, collar, jacket, kurta, saree or dhoti drape), relative positioning, and overall likeness. Keep natural human proportions and do not enlarge the head.
Use simplified solid forms and solid colors only (one uniform color per region), with no painted details, gradients, or photographic skin texture. Keep sculpted surface texture such as hair and beard strands, fabric folds and saree pleats in the shape — only the color must be uniform.
Manufacturing priority: never reproduce clothing patterns, prints, stripes, or small decorative details. Replace patterned clothing with its dominant solid color and use one solid color per garment; a plain golden or silver border is allowed. Thin chains and tiny jewellery become chunky simple shapes or are left out.
Slightly exaggerate facial features, but not too much — only enough to preserve likeness in a physical figurine.
Use at most 5 distinct colors across the whole figurine.
${FACIAL_HAIR}
Use a pure white background. No plinth, pedestal, base, platform, stand, text, logos, names, or writing.
It must look like a real multi-colour 3D printed plastic (PLA) figurine: matte plastic surface, solid opaque material, soft studio lighting. It must not look like a photograph, a Pixar or cartoon character, a hand-painted figure, or a single-color marble, stone, or bronze statue.`;

/** Semi-realistic full-body figurine, only on the customer's request (never with the default previews). */
export function realisticFullBodyPrompt(preservePose?: string): string {
  if (!preservePose) return REALISTIC_FULL_BODY_BASE;
  return `${REALISTIC_FULL_BODY_BASE}
Keep the EXACT same pose and composition as in the source image: ${preservePose}. Do not re-stage or separate the subjects.`;
}

/**
 * Prompt for a POINTED edit (one localized change) on nano-banana-lite.
 * Deliberately minimal: nano is a weak model and extra constraint text makes
 * it change things it shouldn't. No printability rubric here — the source
 * image is already printable and the edit must preserve everything else;
 * enforcement lives on the gpt-image-2 paths.
 */
export function editPrompt(instruction: string): string {
  return `Apply this change: "${instruction}". DO NOT CHANGE ANYTHING ELSE.`;
}

/**
 * Wrap a FULL-IMAGE edit instruction (style/proportions/overall look) with the
 * printability guard. Runs on gpt-image-2 edit — slower but far better when
 * the change affects the whole image.
 */
export function fullEditPrompt(instruction: string): string {
  return `Rework this image as follows: "${instruction}". Keep the subject clearly recognizable. ${PRINTABILITY}`;
}

/**
 * Fixed instruction to turn an arbitrary image (e.g. a design the customer
 * brainstormed in ChatGPT) into a print-ready version. Runs on gpt-image-2
 * edit — the proven prompt for this conversion.
 */
export const MAKE_PRINTABLE_PROMPT = `create a 3d printable version of this. remove the background. use only solid colors, but keep the sculpted surface texture. ${PRINTABILITY}`;

export type Quality = "low" | "medium" | "high";

/** fal accepts Blob inputs and uploads them itself; our URLs are private. */
async function asBlob(url: string): Promise<Blob> {
  const { data, mediaType } = await readImage(url);
  return new Blob([new Uint8Array(data)], { type: mediaType });
}

/** An image between passes: a Blob, a fal CDN URL, or a data: URL from OpenAI. fal gets data: URLs as Blobs. */
type Img = Blob | string;
async function forFal(img: Img): Promise<Blob | string> {
  return typeof img === "string" && img.startsWith("data:") ? asBlob(img) : img;
}
async function forOpenAi(img: Img): Promise<{ data: Buffer; mediaType: string } | string> {
  if (typeof img === "string") return img;
  return { data: Buffer.from(await img.arrayBuffer()), mediaType: img.type || "image/png" };
}

/**
 * Fast, identity-preserving multi-image edit via fal.ai nano-banana-lite.
 * Pass the image to edit first, then any reference images. Returns a PNG URL.
 */
async function nanoEdit(sessionId: string, images: Img[], instruction: string): Promise<string> {
  const result = await fal.subscribe("google/nano-banana-lite/edit", {
    input: {
      prompt: instruction,
      image_urls: await Promise.all(images.map(forFal)),
      output_format: "png",
    },
  });
  void recordImageUsage(sessionId, "fal", FAL_USD.nano);
  return (result.data as { images: { url: string }[] }).images[0].url;
}

export type ImageSize = { width: number; height: number };

/**
 * Run a single GPT-image-2 edit pass: OpenAI direct first (plan credits), fal if
 * that fails. Returns a PNG URL (a data: URL from OpenAI, a CDN URL from fal).
 * Without `imageSize` the output follows the input image's shape.
 */
async function gptEdit(
  sessionId: string,
  images: Img[],
  prompt: string,
  quality: Quality = "medium",
  imageSize?: ImageSize,
): Promise<string> {
  if (openaiImagesOn()) {
    try {
      const out = await openaiImageEdit(await Promise.all(images.map(forOpenAi)), prompt, quality, imageSize);
      void recordImageUsage(sessionId, "openai", out.usd, { input: out.inputTokens, output: out.outputTokens });
      return `data:image/png;base64,${out.png.toString("base64")}`;
    } catch (e) {
      if (e instanceof ImageRefusedError) throw e;
      console.warn(JSON.stringify({ event: "openai_image_fallback", reason: e instanceof Error ? e.message : String(e) }));
    }
  }
  const result = await fal.subscribe("openai/gpt-image-2/edit", {
    input: {
      prompt,
      image_urls: await Promise.all(images.map(forFal)),
      quality,
      output_format: "png",
      ...(imageSize && { image_size: imageSize }),
    },
  });
  void recordImageUsage(sessionId, "fal", FAL_USD.gpt[quality] ?? FAL_USD.gpt.medium);
  return (result.data as { images: { url: string }[] }).images[0].url;
}

// A bust is about as wide as it is tall (a couple's is wider). The default
// output copies the photo's shape, and a tall portrait photo pushed the
// shoulders against the image edges. A square canvas gives them room.
const BUST_IMAGE_SIZE: ImageSize = { width: 1024, height: 1024 };

const DEMO_DELAY_MS = Number(process.env.DEMO_DELAY_MS ?? 1200);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Two style options from a customer photo: [signature figurine, semi-realistic bust].
 * Background removed once; the signature render always gets its low-quality
 * proportion fix (otherwise it reads too realistic); the bust skips it so it
 * keeps natural human proportions. `notes` = the customer's extra details.
 */
export async function createPreviews(
  photoUrl: string,
  sessionId: string,
  opts: { notes?: string; preservePose?: string } = {},
): Promise<[string, string]> {
  if (demoMode()) {
    await sleep(DEMO_DELAY_MS);
    return ["/demo/figurine-stylized.svg", "/demo/figurine-realistic.svg"];
  }
  ensureFal();
  const photo = await asBlob(photoUrl);

  let pixar = pixarPrompt(opts.preservePose);
  let realistic = realisticPrompt(opts.preservePose);
  if (opts.notes) {
    pixar = `${pixar}
${opts.notes}`;
    realistic = `${realistic}
Requested details: ${opts.notes}`;
  }
  const fixPrompt = proportionFixPrompt(opts.preservePose);

  const renderPixar = async (): Promise<string> => {
    const renderUrl = await gptEdit(sessionId, [photo], pixar, "medium");
    return gptEdit(sessionId, [renderUrl], fixPrompt, "low");
  };
  const [pixarUrl, bustUrl] = await Promise.all([renderPixar(), gptEdit(sessionId, [photo], realistic, "medium", BUST_IMAGE_SIZE)]);
  return Promise.all([persistRemoteImage(pixarUrl, sessionId), persistRemoteImage(bustUrl, sessionId)]);
}

// A full-length figure is about 1.5 times as tall as it is wide.
const FULL_BODY_IMAGE_SIZE: ImageSize = { width: 1024, height: 1536 };

/** One semi-realistic full-body preview, only when the customer asks for it (never with the default two). */
export async function createRealisticFullBody(
  photoUrl: string,
  sessionId: string,
  opts: { notes?: string; preservePose?: string } = {},
): Promise<string> {
  if (demoMode()) {
    await sleep(DEMO_DELAY_MS);
    return "/demo/figurine-realistic.svg";
  }
  ensureFal();
  const photo = await asBlob(photoUrl);
  let prompt = realisticFullBodyPrompt(opts.preservePose);
  if (opts.notes) prompt = `${prompt}
Requested details: ${opts.notes}`;
  const url = await gptEdit(sessionId, [photo], prompt, "medium", FULL_BODY_IMAGE_SIZE);
  return persistRemoteImage(url, sessionId);
}

/**
 * A pointed (local) change; references (e.g. the original photo) after the target.
 * gpt-image-2 at OpenAI first (owner, 15 Dec 2026), nano-banana-lite on fal only if
 * OpenAI fails or the credit is used up. The output keeps the target's shape.
 */
export async function quickEdit(
  targetUrl: string,
  referenceUrls: string[],
  instruction: string,
  sessionId: string,
): Promise<string> {
  if (demoMode()) {
    await sleep(DEMO_DELAY_MS / 2);
    return "/demo/figurine-edited.svg";
  }
  ensureFal();
  const blobs = await Promise.all([targetUrl, ...referenceUrls].map(asBlob));
  const prompt = editPrompt(instruction);
  if (openaiImagesOn()) {
    try {
      const done = await openaiImageEdit(await Promise.all(blobs.map(forOpenAi)), prompt, "medium");
      void recordImageUsage(sessionId, "openai", done.usd, { input: done.inputTokens, output: done.outputTokens });
      return persistRemoteImage(`data:image/png;base64,${done.png.toString("base64")}`, sessionId);
    } catch (e) {
      if (e instanceof ImageRefusedError) throw e;
      console.warn(JSON.stringify({ event: "openai_image_fallback", reason: e instanceof Error ? e.message : String(e) }));
    }
  }
  const out = await nanoEdit(sessionId, blobs, prompt);
  return persistRemoteImage(out, sessionId);
}

/** A whole-image change (style, proportions, overall look) on gpt-image-2. */
export async function restyle(targetUrl: string, instruction: string, sessionId: string): Promise<string> {
  if (demoMode()) {
    await sleep(DEMO_DELAY_MS);
    return "/demo/figurine-edited.svg";
  }
  ensureFal();
  const out = await gptEdit(sessionId, [await asBlob(targetUrl)], fullEditPrompt(instruction));
  return persistRemoteImage(out, sessionId);
}

/** Turn an outside design (e.g. made in ChatGPT) into a print-ready version. */
export async function makePrintReady(imageUrl: string, sessionId: string): Promise<string> {
  if (demoMode()) {
    await sleep(DEMO_DELAY_MS);
    return "/demo/figurine-stylized.svg";
  }
  ensureFal();
  const out = await gptEdit(sessionId, [await asBlob(imageUrl)], MAKE_PRINTABLE_PROMPT);
  return persistRemoteImage(out, sessionId);
}
