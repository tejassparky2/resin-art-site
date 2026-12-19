import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentContext } from "@/lib/ai/context";
import { DEFAULT_SETTINGS } from "@/lib/site-types";

const counts = new Map<string, number>();
vi.mock("@/lib/ratelimit", () => ({
  rateLimit: async (key: string, limit: number) => {
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    return { ok: n <= limit, retryAfter: 1 };
  },
}));

const { dailyImageBudgetExceeded, DAILY_PREVIEWS_PER_IP, DAILY_IMAGE_OPS_PER_IP } = await import("@/lib/ai/budget");

const ctx = (ip?: string): AgentContext =>
  ({ sessionId: "s", images: [], imageOps: { previews: 0, edits: 0, total: 0 }, summary: { imageCount: 0 }, products: [], settings: { ...DEFAULT_SETTINGS, whatsapp: "919123456789" }, policies: [], customerIp: ip, origin: "" }) as AgentContext;

describe("daily image budget per visitor (across all chats)", () => {
  beforeEach(() => counts.clear());

  it("allows a normal customer, then pauses previews after the daily limit", async () => {
    for (let i = 0; i < DAILY_PREVIEWS_PER_IP; i++) expect(await dailyImageBudgetExceeded(ctx("1.2.3.4"), "preview")).toBeNull();
    const blocked = await dailyImageBudgetExceeded(ctx("1.2.3.4"), "preview");
    expect(blocked?.error).toMatch(/paused for today/);
    expect(blocked?.error).toMatch(/WhatsApp/);
    // another visitor is unaffected
    expect(await dailyImageBudgetExceeded(ctx("5.6.7.8"), "preview")).toBeNull();
  });

  it("caps all image operations per day too", async () => {
    for (let i = 0; i < DAILY_IMAGE_OPS_PER_IP; i++) expect(await dailyImageBudgetExceeded(ctx("9.9.9.9"), "edit")).toBeNull();
    expect(await dailyImageBudgetExceeded(ctx("9.9.9.9"), "edit")).not.toBeNull();
  });

  it("never blocks when the IP is unknown (local/dev)", async () => {
    for (let i = 0; i < 100; i++) expect(await dailyImageBudgetExceeded(ctx(undefined), "preview")).toBeNull();
  });
});
