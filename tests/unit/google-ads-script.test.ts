import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { googleAdsScript } from "@/lib/google-ads-script";

/** Runs the script the owner pastes into Google Ads, against a fake Google Ads account. */
const NO_PURCHASES = { code: 200, text: '{"conversionName":"Website purchase (orders)","rows":[]}' };

function run(costByDay: Record<string, number>, answer = { code: 200, text: '{"ok":true,"saved":7}' }, purchases = NO_PURCHASES, { preview = true, hour = "14" } = {}) {
  const sent: { url: string; opts: { method: string; headers: Record<string, string>; payload: string } }[] = [];
  const logs: string[] = [];
  let query = "";
  const uploads: { columns: string[]; offline: boolean; rows: Record<string, unknown>[]; applied: boolean }[] = [];
  const rows = Object.entries(costByDay).map(([date, rs]) => ({ segments: { date }, metrics: { costMicros: String(Math.round(rs * 1e6)) } }));
  const sandbox = {
    AdsApp: {
      currentAccount: () => ({ getTimeZone: () => "Asia/Kolkata" }),
      getExecutionInfo: () => ({ isPreview: () => preview }),
      bulkUploads: () => ({
        newCsvUpload: (columns: string[]) => {
          const u = { columns, offline: false, rows: [] as Record<string, unknown>[], applied: false };
          uploads.push(u);
          return {
            forOfflineConversions: () => (u.offline = true),
            setFileName: () => {},
            append: (r: Record<string, unknown>) => u.rows.push(r),
            apply: () => (u.applied = true),
          };
        },
      }),
      search: (q: string) => {
        query = q;
        let i = 0;
        return { hasNext: () => i < rows.length, next: () => rows[i++] };
      },
    },
    Utilities: {
      formatDate: (d: Date, tz: string, f: string) => {
        if (f === "H") return hour;
        expect(f).toBe("yyyy-MM-dd");
        return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
      },
    },
    UrlFetchApp: {
      fetch: (url: string, opts: (typeof sent)[number]["opts"]) => {
        sent.push({ url, opts });
        const a = url.endsWith("/api/ad-spend/purchases") ? purchases : answer;
        return { getResponseCode: () => a.code, getContentText: () => a.text };
      },
    },
    Logger: { log: (s: string) => logs.push(s) },
  };
  vm.createContext(sandbox);
  vm.runInContext(`${googleAdsScript("https://yours3dindia.com", "k".repeat(48))}\nmain();`, sandbox);
  return { sent, logs, query, uploads };
}

const ist = (msAgo: number) => new Date(Date.now() - msAgo + 5.5 * 3_600_000).toISOString().slice(0, 10);

describe("Google Ads script (pasted once into Google Ads → Scripts)", () => {
  it("sends cost per day for the last 7 days, today included, to the website with the key", () => {
    const today = ist(0);
    const yesterday = ist(86_400_000);
    const { sent, logs, query } = run({ [yesterday]: 308.19, [today]: 217.51 });
    expect(query).toContain(`BETWEEN '${ist(6 * 86_400_000)}' AND '${today}'`);
    expect(sent).toHaveLength(2); // spend, then the purchases list
    expect(sent[0].url).toBe("https://yours3dindia.com/api/ad-spend/sync");
    expect(sent[0].opts.headers.Authorization).toBe(`Bearer ${"k".repeat(48)}`);
    const body = JSON.parse(sent[0].opts.payload) as { via: string; rows: { channel: string; day: string; amountInr: number }[] };
    expect(body.via).toBe("Google Ads script");
    expect(body.rows).toHaveLength(7);
    expect(body.rows.at(-1)).toEqual({ channel: "Google", day: today, amountInr: 217.51 });
    expect(body.rows.at(-2)).toEqual({ channel: "Google", day: yesterday, amountInr: 308.19 });
    expect(body.rows[0].amountInr).toBe(0);
    expect(logs.some((l) => l.includes("Website answered 200"))).toBe(true);
    expect(logs.at(-1)).toBe("Purchases: none to upload");
  });

  it("uploads paid orders from Google ad clicks to the purchase conversion (owner, 28 Nov 2026)", () => {
    const rows = [{ gclid: "Cj0KCQ-test-click-id", time: "2026-11-13 23:48:13+0530", value: 6999, orderId: "00023" }];
    const { sent, uploads, logs } = run({}, undefined, { code: 200, text: JSON.stringify({ conversionName: "Website purchase (orders)", rows }) });
    expect(sent[1].url).toBe("https://yours3dindia.com/api/ad-spend/purchases");
    expect(sent[1].opts.headers.Authorization).toBe(`Bearer ${"k".repeat(48)}`);
    expect(uploads).toHaveLength(1);
    expect(uploads[0].offline).toBe(true);
    expect(uploads[0].applied).toBe(true);
    expect(uploads[0].rows).toEqual([
      { "Google Click ID": "Cj0KCQ-test-click-id", "Conversion Name": "Website purchase (orders)", "Conversion Time": "2026-11-13 23:48:13+0530", "Conversion Value": 6999, "Conversion Currency": "INR", "Order ID": "00023" },
    ]);
    expect(logs.at(-1)).toBe("Purchases: uploaded 1 (#00023 Rs 6999)");
  });

  it("on the hourly schedule, purchases go up once a day at 9 am (spend every hour)", () => {
    const at2pm = run({}, undefined, NO_PURCHASES, { preview: false, hour: "14" });
    expect(at2pm.sent).toHaveLength(1);
    expect(at2pm.logs.at(-1)).toBe("Purchases: next upload at 9 am");
    const at9am = run({}, undefined, NO_PURCHASES, { preview: false, hour: "9" });
    expect(at9am.sent.map((x) => x.url)).toEqual(["https://yours3dindia.com/api/ad-spend/sync", "https://yours3dindia.com/api/ad-spend/purchases"]);
  });

  it("stops with a clear message when the purchases list can't be read", () => {
    expect(() => run({}, undefined, { code: 403, text: '{"error":"Forbidden"}' })).toThrow("Could not read purchases");
  });

  it("fails loudly in Google Ads when the website refuses (so the owner sees it in the script log)", () => {
    expect(() => run({}, { code: 403, text: '{"error":"Forbidden"}' })).toThrow("did not accept");
  });
});
