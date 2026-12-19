import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { forModel, messageText, orderCardMessage, TEAM_MAX_IMAGES, teamMessage, teamMeta, teamModeActive } from "@/lib/team-chat";
import { deriveOrderSummary, deriveWorkspace } from "@/lib/workspace";

describe("team images in the studio chat (owner, 12 Nov 2026)", () => {
  it("a team message puts the images first, then the text, and is marked as the team's", () => {
    const m = teamMessage("Here is your reference design", "Yours3D team", [
      { url: "/api/files/11111111-1111-4111-8111-111111111111", mediaType: "image/jpeg" },
    ]);
    expect(teamMeta(m)?.by).toBe("Yours3D team");
    expect(m.parts.map((p) => p.type)).toEqual(["file", "text"]);
    expect(messageText(m)).toBe("Here is your reference design");
  });

  it("a photo with no text is allowed", () => {
    const m = teamMessage("", "Yours3D team", [{ url: "/api/files/x", mediaType: "image/png" }]);
    expect(m.parts.map((p) => p.type)).toEqual(["file"]);
  });

  it("the AI never gets the private image link, only a note that the team sent images", () => {
    const user: UIMessage = { id: "u1", role: "user", parts: [{ type: "text", text: "hi" }] };
    const team = teamMessage("Your design", "Yours3D team", [
      { url: "/api/files/a", mediaType: "image/jpeg" },
      { url: "/api/files/b", mediaType: "image/jpeg" },
    ]);
    const [, seen] = forModel([user, team]);
    expect(seen.parts.some((p) => p.type === "file")).toBe(false);
    const text = seen.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ");
    expect(text).toContain("sent the customer 2 images");
    expect(text).toContain("[Message from our human team, not from you]: Your design");
  });

  it("allows a handful of photos per message", () => {
    expect(TEAM_MAX_IMAGES).toBe(4);
  });
});

describe("order card from the team (owner, 22 Nov 2026: 'send them order card')", () => {
  const user: UIMessage = { id: "u1", role: "user", parts: [{ type: "file", mediaType: "image/jpeg", url: "/api/files/photo" }] };
  const team = teamMessage("Is this looks good?", "Yours3D team", [{ url: "/api/files/team-design", mediaType: "image/jpeg" }]);

  it("an image the team sends is a design the AI can order, with the same id the AI is told", () => {
    const ws = deriveWorkspace([user, team]);
    expect(ws.map((w) => w.kind)).toEqual(["uploaded", "generated"]);
    expect(ws[1]).toMatchObject({ id: `${team.id}:0`, url: "/api/files/team-design", label: "design from our team" });
    const note = forModel([team])[0].parts.map((p) => (p.type === "text" ? p.text : "")).join(" ");
    expect(note).toContain(`Workspace id: ${team.id}:0`);
  });

  it("the card is the AI's own order card for that design, and hands the chat back to the AI", () => {
    const sizes = [{ id: "13cm", label: "Small · 13 cm", priceInr: 3499 }];
    const card = orderCardMessage({ imageId: `${team.id}:0`, imageUrl: "/api/files/team-design", product: { id: "solo-figurine", name: "Solo figurine", sizes }, by: "Yours3D team" });
    const tool = card.parts.find((p) => p.type === "tool-showOrderCard") as unknown as { state: string; input: Record<string, unknown>; output: Record<string, unknown> };
    expect(tool.state).toBe("output-available");
    expect(tool.input).toEqual({ imageId: `${team.id}:0`, productId: "solo-figurine", fullBodySemiRealistic: false });
    expect(tool.output).toMatchObject({ imageUrl: "/api/files/team-design", productId: "solo-figurine", productName: "Solo figurine", sizes });
    expect(teamModeActive([user, team])).toBe(true);
    expect(teamModeActive([user, team, card])).toBe(false); // the AI files the order when "Place my order" arrives
    expect(deriveOrderSummary([user, team, card])).toMatchObject({ designUrl: "/api/files/team-design", productId: "solo-figurine" });
  });
});
