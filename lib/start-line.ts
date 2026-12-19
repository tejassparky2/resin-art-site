import { IMAGE_TOOLS } from "@/lib/workspace";

const IMAGE_PARTS = new Set<string>(IMAGE_TOOLS.map((t) => `tool-${t}`));

/**
 * Owner (15 Dec 2026): the customer must see a line of text BEFORE the image,
 * so they know the studio is working on it. The AI is told to write first, but
 * when it calls an image tool before writing anything, this line is shown above
 * the working card (and stays above the finished image).
 */
const START_LINE: Record<string, string> = {
  "tool-createFigurinePreviews": "Got your photo! I'm sculpting two looks for you now. This takes about 1–2 minutes.",
  "tool-createSemiRealisticFullBody": "Got it! I'm sculpting your full-length semi-realistic figurine now. This takes about 1–2 minutes.",
  "tool-quickEdit": "On it! Making your change now, just a few seconds.",
  "tool-restyleImage": "On it! I'm reworking the whole design now. This takes about a minute.",
  "tool-makePrintReady": "Got it! I'm making your design print-ready now. This takes about a minute.",
};

/** The start line for parts[i] when it's the first image tool and no text came before it. */
export function startLineFor(parts: { type: string; text?: string }[], i: number): string | null {
  const line = START_LINE[parts[i]?.type];
  if (!line) return null;
  for (let j = 0; j < i; j++) {
    if (parts[j].type === "text" && parts[j].text?.trim()) return null;
    if (IMAGE_PARTS.has(parts[j].type)) return null;
  }
  return line;
}
