import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { isBlockedBy, phoneKey } from "@/lib/studio-block";

describe("studio blocks (owner, 2 Dec 2026)", () => {
  const blocks = { ownerIds: ["browser-a"], phones: ["+91 98765 00001"] };
  it("matches the blocked browser", () => {
    expect(isBlockedBy(blocks, { ownerId: "browser-a" })).toBe(true);
    expect(isBlockedBy(blocks, { ownerId: "browser-b" })).toBe(false);
  });
  it("matches the number in any format", () => {
    expect(phoneKey("+91 98765 00001")).toBe("9876500001");
    expect(isBlockedBy(blocks, { ownerId: "browser-b", phones: ["919876500001"] })).toBe(true);
    expect(isBlockedBy(blocks, { ownerId: "browser-b", phones: ["9876543210", null] })).toBe(false);
  });
  it("blocks nobody when the list is empty", () => {
    expect(isBlockedBy({ ownerIds: [], phones: [] }, { ownerId: "x", phones: ["9876500001"] })).toBe(false);
  });
});
