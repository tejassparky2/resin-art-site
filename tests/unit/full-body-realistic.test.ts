import { describe, expect, it } from "vitest";
import {
  FULL_BODY_REALISTIC_LABEL,
  FULL_BODY_SIZE_RULE,
  MIN_FULL_BODY_REALISTIC_CM,
  RECOMMENDED_FULL_BODY_REALISTIC_CM,
  fullBodyRealisticSizes,
  fullBodyRecommendedSizeIds,
} from "@/lib/ai/full-body";

const sizes = [
  { id: "s", label: "Small · 13 cm (5.1 in)", priceInr: 5999 },
  { id: "m", label: "Standard · 15 cm (5.9 in)", priceInr: 6999 },
  { id: "l", label: "Large · 18 cm (7.1 in)", priceInr: 7999 },
  { id: "xl", label: "XL · 20 cm (7.9 in)", priceInr: 8999 },
];

describe("semi-realistic full-body figurines (owner, 7 Dec 2026)", () => {
  it("offers 15 cm and larger, and recommends 18 and 20 cm (owner, 8 Dec 2026)", () => {
    expect(MIN_FULL_BODY_REALISTIC_CM).toBe(15);
    expect(RECOMMENDED_FULL_BODY_REALISTIC_CM).toBe(18);
    expect(fullBodyRealisticSizes(sizes).map((s) => s.id)).toEqual(["m", "l", "xl"]);
    expect(fullBodyRecommendedSizeIds(fullBodyRealisticSizes(sizes))).toEqual(["l", "xl"]);
  });
  it("keeps sizes without a cm figure, and keeps everything when no size is big enough", () => {
    expect(fullBodyRealisticSizes([{ label: "Custom size" }, { label: "13 cm" }]).map((s) => s.label)).toEqual(["Custom size"]);
    expect(fullBodyRealisticSizes([{ label: "12 cm" }, { label: "13 cm" }])).toHaveLength(2);
  });
  it("tells the customer the size rule and the smaller-size alternatives", () => {
    expect(FULL_BODY_SIZE_RULE).toMatch(/15 cm or larger/);
    expect(FULL_BODY_SIZE_RULE).toMatch(/recommend 18 cm \(Large\) or 20 cm \(XL\)/);
    expect(FULL_BODY_SIZE_RULE).toMatch(/bust/);
    expect(FULL_BODY_SIZE_RULE).toMatch(/stylized/);
    expect(FULL_BODY_REALISTIC_LABEL).toBe("semi-realistic full-body preview");
  });
});

describe("full-body semi-realistic prompt", async () => {
  const { realisticFullBodyPrompt, realisticPrompt } = await import("@/lib/ai/render");
  it("is full length, printable and plastic-looking, and the default bust is unchanged", () => {
    const p = realisticFullBodyPrompt();
    expect(p).toMatch(/FULL-BODY/);
    expect(p).toMatch(/head to feet/);
    expect(p).toMatch(/at most 5 distinct colors/);
    expect(p).toMatch(/matte plastic/);
    expect(p).toMatch(/No plinth, pedestal, base/);
    expect(realisticFullBodyPrompt("he holds her arm")).toMatch(/EXACT same pose.*he holds her arm/);
    expect(realisticPrompt()).toMatch(/bust/);
    expect(realisticPrompt()).not.toMatch(/FULL-BODY/);
    // A kneeling adult with a standing child must still come out as a bust, not full length (8 Dec 2026).
    const posed = realisticPrompt("man kneeling, boy standing holding a football, white shoes");
    expect(posed).toMatch(/bust framing always wins/);
    expect(posed).toMatch(/Never turn the bust into a full-length/);
    expect(posed).not.toMatch(/include it whole/);
  });
});

describe("order card for a semi-realistic full-body design (owner, 8 Dec 2026)", async () => {
  const React = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { OrderCard } = await import("@/components/studio/cards");
  it("starts on 18 cm, marks 18 and 20 cm Recommended and shows the size advice", () => {
    const allowed = fullBodyRealisticSizes(sizes);
    const recommended = fullBodyRecommendedSizeIds(allowed);
    const html = renderToStaticMarkup(
      React.createElement(OrderCard, {
        imageUrl: "/x.png",
        productName: "Couple figurine",
        sizes: allowed,
        recommendedSizeIds: recommended,
        defaultSizeId: recommended[0],
        sizeRule: FULL_BODY_SIZE_RULE,
        onPlaceOrder: () => {},
      }),
    );
    expect(html).not.toMatch(/aria-label="Small · 13 cm/);
    expect(html).toMatch(/aria-label="Standard · 15 cm/);
    expect(html.match(/data-testid="size-recommended"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Large · 18 cm/);
    expect(html).toMatch(/15 cm or larger/);
  });
});

describe("full body on every order card path (owner, 8 Dec 2026: a customer's own full-length design showed 13 cm)", async () => {
  const { orderCardMessage } = await import("@/lib/team-chat");
  const { tools } = await import("@/lib/ai/tools");
  it("the team's order card hides 13 cm and recommends 18/20 cm when full body", () => {
    const product = { id: "solo-figurine", name: "Solo figurine", sizes };
    const card = (fullBody: boolean) =>
      orderCardMessage({ imageId: "a", imageUrl: "/a.png", product, by: "team", fullBody }).parts.find((p) => p.type === "tool-showOrderCard") as unknown as {
        output: { sizes: { id: string }[]; recommendedSizeIds?: string[]; defaultSizeId?: string };
      };
    expect(card(true).output.sizes.map((s) => s.id)).toEqual(["m", "l", "xl"]);
    expect(card(true).output.recommendedSizeIds).toEqual(["l", "xl"]);
    expect(card(true).output.defaultSizeId).toBe("l");
    expect(card(false).output.sizes).toHaveLength(4);
    expect(card(false).output.recommendedSizeIds).toBeUndefined();
  });
  it("the AI must decide full body on every order card (the field is required)", () => {
    const schema = (tools.showOrderCard as unknown as { inputSchema: { safeParse: (v: unknown) => { success: boolean } } }).inputSchema;
    expect(schema.safeParse({ imageId: "a", productId: "solo-figurine" }).success).toBe(false);
    expect(schema.safeParse({ imageId: "a", productId: "solo-figurine", fullBodySemiRealistic: true }).success).toBe(true);
  });
  it("the studio rules cover the customer's own full-length design", async () => {
    const prompt = await import("@/lib/ai/prompt");
    const src = Object.values(prompt).filter((v) => typeof v === "function" || typeof v === "string").map(String).join("\n");
    expect(src).toMatch(/makePrintReady\. If that design is a full-length figure with natural, semi-realistic proportions/);
  });
});
