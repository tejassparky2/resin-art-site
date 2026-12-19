import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-aispend-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const { getDb } = await import("@/lib/db/client");
const { aiUsage } = await import("@/lib/db/schema");
const { aiSpend, resolveRange } = await import("@/lib/data/analytics");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

describe("Profit's AI line counts only what is paid outside the plans (owner, 7–8 Dec 2026)", () => {
  it("Claude chat and OpenAI images are on plan credits; fal and old unlabelled chat are paid", async () => {
    const db = await getDb();
    const ts = new Date(Date.now() - 60 * 60 * 1000);
    const row = (costUsd: number, provider: string | null, kind: string | null) => ({ id: crypto.randomUUID(), ts, sessionId: "s", inputTokens: 1, outputTokens: 1, costUsd, provider, kind });
    await db.insert(aiUsage).values([
      row(0.5, "anthropic", "chat"),
      row(0.3, null, null), // chat before 8 Dec, paid through fal/gateway
      row(0.07, "openai", "image"),
      row(0.06, "fal", "image"),
      row(0.001, "fal", "image"),
    ]);
    const { total } = await aiSpend(resolveRange("7d"));
    expect(total.chatUsd).toBeCloseTo(0.8, 6); // image rows are not chat
    expect(total.paidUsd).toBeCloseTo(0.3 + 0.06 + 0.001, 6);
  }, 60_000);
});
