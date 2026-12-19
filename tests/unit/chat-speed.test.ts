import { afterEach, describe, expect, it } from "vitest";
import { speedOptions } from "@/lib/ai/agent";

const KEYS = ["DEMO_MODE", "ANTHROPIC_API_KEY", "LLM_EFFORT", "LLM_SPEED"] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
afterEach(() => { for (const k of KEYS) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]); });

describe("studio chat speed (owner, 7 Dec 2026: slow replies lose customers)", () => {
  it("runs Claude at low effort by default, standard speed", () => {
    delete process.env.DEMO_MODE; delete process.env.LLM_EFFORT; delete process.env.LLM_SPEED;
    process.env.ANTHROPIC_API_KEY = "test-key";
    expect(speedOptions()).toEqual({ anthropic: { effort: "low" } });
  });
  it("LLM_EFFORT and LLM_SPEED=fast are honoured; unknown values fall back to low", () => {
    delete process.env.DEMO_MODE; process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.LLM_EFFORT = "medium"; process.env.LLM_SPEED = "fast";
    expect(speedOptions()).toEqual({ anthropic: { effort: "medium", speed: "fast" } });
    process.env.LLM_EFFORT = "max"; delete process.env.LLM_SPEED;
    expect(speedOptions()).toEqual({ anthropic: { effort: "low" } });
  });
  it("sends nothing to other providers (fal, demo)", () => {
    delete process.env.ANTHROPIC_API_KEY; process.env.DEMO_MODE = "true";
    expect(speedOptions()).toEqual({});
  });
});
