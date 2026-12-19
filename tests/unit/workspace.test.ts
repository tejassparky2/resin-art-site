import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { countImageOps, deriveOrderSummary, deriveWorkspace, fallbackTitle, shareDesignUrl, shareDesignUrls } from "@/lib/workspace";

const photo = "/api/files/0f8fad5b-d9cb-469f-a165-70867728950e";

const conversation = [
  { id: "u1", role: "user", parts: [{ type: "text", text: "Make me a figurine" }, { type: "file", mediaType: "image/jpeg", url: photo }] },
  {
    id: "a1",
    role: "assistant",
    parts: [
      { type: "step-start" },
      {
        type: "tool-createFigurinePreviews",
        state: "output-available",
        output: { imageUrls: ["/g/a.png", "/g/b.png"], optionLabels: ["Stylized", "Semi-realistic"], label: "figurine preview" },
      },
      { type: "tool-quickEdit", state: "output-available", output: { error: "budget" } },
      { type: "tool-quickEdit", state: "output-error", errorText: "boom" },
    ],
  },
  {
    id: "a2",
    role: "assistant",
    parts: [
      { type: "tool-showOrderCard", state: "output-available", output: { imageUrl: "/g/a.png", productId: "solo", productName: "Solo figurine" } },
      { type: "tool-saveOrderDetails", state: "output-available", output: { sizeLabel: "Standard", baseText: "Asha" } },
      {
        type: "tool-placeOrder",
        state: "output-available",
        output: { ok: true, orderId: "o1", productName: "Solo figurine", sizeLabel: "Small", baseText: "Asha", priceInr: 3999, imageUrl: "/g/a.png" },
      },
    ],
  },
] as unknown as UIMessage[];

describe("deriveWorkspace", () => {
  it("assigns stable ids to uploads and every generated option", () => {
    const ws = deriveWorkspace(conversation);
    expect(ws.map((w) => w.id)).toEqual(["u1:1", "a1:1:0", "a1:1:1"]);
    expect(ws[0]).toMatchObject({ kind: "uploaded", url: photo, label: "customer photo" });
    expect(ws[1].label).toBe("figurine preview 1 (Stylized)");
    expect(ws[2].label).toBe("figurine preview 2 (Semi-realistic)");
  });

  it("ignores failed tool outputs", () => {
    expect(deriveWorkspace(conversation).some((w) => w.id.startsWith("a1:2"))).toBe(false);
  });
});

describe("countImageOps", () => {
  it("counts attempts including failures", () => {
    expect(countImageOps(conversation)).toEqual({ previews: 1, edits: 2, total: 3 });
  });
});

describe("deriveOrderSummary", () => {
  it("reflects the placed order", () => {
    const s = deriveOrderSummary(conversation);
    expect(s).toMatchObject({
      orderId: "o1",
      productName: "Solo figurine",
      sizeLabel: "Small",
      baseText: "Asha",
      priceInr: 3999,
      designUrl: "/g/a.png",
      imageCount: 3,
    });
  });
});

describe("deriveOrderSummary — chosen option", () => {
  it("shows the preview the customer picked", () => {
    const msgs = [
      conversation[0],
      conversation[1],
      { id: "u2", role: "user", parts: [{ type: "text", text: "I'll go with the Semi-realistic look — let's continue." }] },
    ] as unknown as UIMessage[];
    expect(deriveOrderSummary(msgs).designUrl).toBe("/g/b.png");
  });
});

describe("fallbackTitle", () => {
  it("uses the first text, or a photo label", () => {
    expect(fallbackTitle(conversation[0])).toBe("Make me a figurine");
    expect(fallbackTitle({ id: "x", role: "user", parts: [{ type: "file", mediaType: "image/png", url: photo }] } as UIMessage)).toBe("Photo design");
    expect(fallbackTitle(null)).toBe("New design");
  });
});

describe("shareDesignUrls (what the owner sends on WhatsApp)", () => {
  const previewsOnly = conversation.slice(0, 2);
  it("before a choice: both preview looks, recommended first; never the customer's photo", () => {
    expect(shareDesignUrls(previewsOnly)).toEqual(["/g/a.png", "/g/b.png"]);
    expect(shareDesignUrl(previewsOnly)).toBe("/g/a.png");
    expect(shareDesignUrls(previewsOnly)).not.toContain(photo);
  });
  it("after an edit: the latest edit", () => {
    const edited = [
      ...previewsOnly,
      { id: "a3", role: "assistant", parts: [{ type: "tool-quickEdit", state: "output-available", output: { imageUrl: "/g/c.png", label: "edited design" } }] },
    ] as unknown as UIMessage[];
    expect(shareDesignUrls(edited)).toEqual(["/g/c.png"]);
  });
  it("once chosen or ordered: just that design", () => {
    expect(shareDesignUrls(conversation)).toEqual(["/g/a.png"]);
  });
  it("no designs yet: nothing", () => {
    expect(shareDesignUrls(conversation.slice(0, 1))).toEqual([]);
  });
});
