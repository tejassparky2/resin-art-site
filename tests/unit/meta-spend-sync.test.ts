import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-spend-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const { saveMetaConfig } = await import("@/lib/meta");
const { syncMetaSpend, getSpendSyncStatus, lastDays } = await import("@/lib/ad-spend-sync");
const { addAdSpend, listAdSpend } = await import("@/lib/data/ads");

const ACCOUNT = "2157224878473179";
let seen: URL[] = [];

/** Meta's Graph API, faked: `answer` gets each request URL and returns the JSON body. */
function fakeMeta(answer: (url: URL) => unknown) {
  seen = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: URL | string) => {
      const url = new URL(String(input));
      seen.push(url);
      const body = answer(url) as { error?: unknown };
      return new Response(JSON.stringify(body), { status: body?.error ? 400 : 200, headers: { "content-type": "application/json" } });
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

describe("Meta ad spend from the Marketing API", () => {
  it("without any Meta key it says what to do and calls nothing", async () => {
    fakeMeta(() => ({}));
    const r = await syncMetaSpend();
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toContain("No Meta access key");
    expect(seen).toHaveLength(0);
  }, 60_000); // first use starts the embedded database, slow when all test files run at once

  it("reads 7 days into Admin → Ads (one row per day, replacing a typed one; no-spend days stay empty)", async () => {
    const days = lastDays();
    await saveMetaConfig({ capiToken: "c".repeat(60) }); // only the Conversions API key: tried first
    await addAdSpend({ channel: "Meta", day: days[6], amountInr: 999, note: "typed" });
    fakeMeta((url) => {
      if (url.pathname.endsWith("/me/adaccounts")) return { data: [{ account_id: ACCOUNT, name: "Yours3D" }] };
      if (url.pathname.endsWith(`/act_${ACCOUNT}/insights`)) {
        expect(JSON.parse(url.searchParams.get("time_range")!)).toEqual({ since: days[0], until: days[6] });
        expect(url.searchParams.get("time_increment")).toBe("1");
        return {
          data: [
            { date_start: days[5], date_stop: days[5], spend: "308.19", account_currency: "INR" },
            { date_start: days[6], date_stop: days[6], spend: "93.36", account_currency: "INR" },
          ],
        };
      }
      return { error: { message: `unexpected ${url.pathname}` } };
    });

    const r = await syncMetaSpend();
    expect(r).toMatchObject({ ok: true, account: ACCOUNT });
    const meta = (await listAdSpend(days[0], days[6])).filter((s) => s.channel === "Meta");
    expect(meta.map((s) => [s.day, s.amountInr])).toEqual([
      [days[6], 93],
      [days[5], 308],
    ]);
    expect(meta[0].note).toMatch(/^auto · Meta API · .*\(day not over\)$/);
    expect(await getSpendSyncStatus()).toMatchObject({ meta: { ok: true, account: ACCOUNT, key: "capi", days: 2 } });
  }, 60_000);

  it("asks which ad account when the key sees several, and refuses a non-rupee account", async () => {
    await saveMetaConfig({ adsToken: "a".repeat(60), adAccountId: "" });
    fakeMeta(() => ({ data: [{ account_id: "111111", name: "Sparky" }, { account_id: ACCOUNT, name: "Yours3D" }] }));
    const several = await syncMetaSpend();
    expect(!several.ok && several.error).toContain("sees 2 ad accounts");
    expect(seen[0].searchParams.get("access_token")).toBe("a".repeat(60)); // the ads key wins over the CAPI one

    await saveMetaConfig({ adAccountId: "111111" });
    fakeMeta(() => ({ data: [{ date_start: lastDays()[6], spend: "5", account_currency: "USD" }] }));
    const usd = await syncMetaSpend();
    expect(!usd.ok && usd.error).toContain("USD");
  }, 60_000);

  it("passes Meta's own error on (e.g. a key without ads_read) and never the key", async () => {
    await saveMetaConfig({ adAccountId: ACCOUNT });
    fakeMeta(() => ({ error: { message: "(#200) Requires ads_read permission", code: 200 } }));
    const r = await syncMetaSpend();
    expect(!r.ok && r.error).toContain("ads_read");
    expect(JSON.stringify(await getSpendSyncStatus())).not.toContain("a".repeat(60));
    expect(await getSpendSyncStatus()).toMatchObject({ meta: { ok: false } });
  }, 60_000);
});
