import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import {
  dueLabel,
  followUpDueAt,
  followUpDueNow,
  followUpMessage,
  medianFirstReplyMinutes,
  nextFollowUpStep,
  quickReplies,
} from "@/lib/follow-up";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-followup-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const telegramSend = vi.fn(async () => true);
vi.mock("@/lib/alerts", () => ({
  getAlertsConfig: async () => ({ telegramBotToken: "t", telegramChatId: "c" }),
  alertsConnected: () => true,
  siteUrl: (p: string) => `https://example.com${p}`,
  telegramSend,
}));

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const H = 3_600_000;
const base = { followUpCount: 0, lastFollowUpAt: null as Date | null, followUpStoppedAt: null as Date | null };

describe("follow-up sequence (owner said yes to the sales plan, 11 Nov 2026)", () => {
  it("message 1 is due at once, then 2 after 4 h, 3 after 20 h more, 4 after 48 h more, then it stops", () => {
    const t0 = new Date("2026-11-12T06:00:00Z");
    expect(nextFollowUpStep(base)).toBe(1);
    expect(followUpDueAt(base)).toBeNull();
    const after1 = { ...base, followUpCount: 1, lastFollowUpAt: t0 };
    expect(nextFollowUpStep(after1)).toBe(2);
    expect(followUpDueAt(after1)).toEqual(new Date(t0.getTime() + 4 * H));
    expect(followUpDueNow(after1, new Date(t0.getTime() + 3 * H))).toBe(false);
    expect(followUpDueNow(after1, new Date(t0.getTime() + 4 * H))).toBe(true);
    expect(followUpDueAt({ ...base, followUpCount: 2, lastFollowUpAt: t0 })).toEqual(new Date(t0.getTime() + 20 * H));
    expect(followUpDueAt({ ...base, followUpCount: 3, lastFollowUpAt: t0 })).toEqual(new Date(t0.getTime() + 48 * H));
    expect(nextFollowUpStep({ ...base, followUpCount: 4, lastFollowUpAt: t0 })).toBeNull();
  });

  it("a paid order or 'Stop reminders' ends it", () => {
    expect(nextFollowUpStep({ ...base, followUpCount: 1, lastFollowUpAt: new Date(), paid: true })).toBeNull();
    expect(nextFollowUpStep({ ...base, followUpCount: 1, lastFollowUpAt: new Date(), followUpStoppedAt: new Date() })).toBeNull();
  });

  it("each message says the right thing for where the customer is", () => {
    const common = { brand: "Yours3D", origin: "https://y.in", customerName: "Asha", sessionId: "abc" };
    expect(followUpMessage({ ...common, step: 1, designCount: 2 })).toBe("Hi Asha! This is Yours3D. Your designs are ready: https://y.in/s/abc\nWhich one do you like more, 1 or 2?");
    expect(followUpMessage({ ...common, step: 1, designCount: 1 })).toContain("Your design is ready");
    expect(followUpMessage({ ...common, step: 1, designCount: 0 })).toContain("send me a clear photo here and I'll make your free preview");
    expect(followUpMessage({ ...common, step: 2, designCount: 2 })).toContain("comes out as a real print: https://y.in/recent-orders");
    const m3 = followUpMessage({ ...common, step: 3, designCount: 2, arrivesBy: "Sat, 22 Nov", deliveryDays: "7–10", occasionLine: "For Christmas, the last order date is Sat, 13 Dec." });
    expect(m3).toBe("Hi Asha! If you order today, it reaches you by Sat, 22 Nov. Delivery takes 7–10 days, often sooner.\nFor Christmas, the last order date is Sat, 13 Dec.\nYour design: https://y.in/s/abc");
    expect(followUpMessage({ ...common, step: 4 })).toBe("Hi Asha! Shall I keep your design saved for you, or close it? Either is fine. https://y.in/s/abc");
    // Orders keep their own messages; paid ones get the thank-you.
    const order = { id: "o1", productName: "Solo figurine", sizeLabel: "Small · 13 cm" };
    expect(followUpMessage({ ...common, order, step: 1 })).toContain("Thanks for your order with Yours3D");
    expect(followUpMessage({ ...common, order, step: 2 })).toContain("Just checking on your Yours3D order");
    expect(followUpMessage({ ...common, order, paid: true })).toContain("We've received your payment");
    // Without a step it is message 1, as the Telegram alerts use it.
    expect(followUpMessage({ brand: "Yours3D", origin: "https://y.in", sessionId: "abc" })).toMatch(/^Hi! This is Yours3D\./);
  });

  it("ready answers use the catalog prices and only stated facts", () => {
    const r = quickReplies({ origin: "https://y.in", soloFromInr: 3499, coupleFromInr: 5999, city: "Bengaluru" });
    expect(r.map((x) => x.label)).toEqual(["Price?", "Will it look like me?", "Is it safe to pay first?"]);
    expect(r[0].text).toBe("Solo is from ₹3,499 and couple from ₹5,999. Free delivery across India and a free name base are included. No hidden charges.");
    expect(r[2].text).toContain("We're in Bengaluru.");
    expect(quickReplies({ origin: "https://y.in", soloFromInr: null, coupleFromInr: null }).map((x) => x.label)).not.toContain("Price?");
  });

  it("due labels and the lead → first message median", () => {
    const now = Date.parse("2026-11-12T06:00:00Z");
    expect(dueLabel(new Date(now - 1), now)).toBe("due now");
    expect(dueLabel(new Date(now + 25 * 60_000), now)).toBe("due in 25m");
    expect(dueLabel(new Date(now + 4 * H), now)).toBe("due in 4h");
    const lead = (leadMin: number, replyMin: number | null) => ({
      leadAt: new Date(now - leadMin * 60_000),
      firstFollowUpAt: replyMin === null ? null : new Date(now - leadMin * 60_000 + replyMin * 60_000),
    });
    expect(medianFirstReplyMinutes([lead(100, 5), lead(200, 15), lead(300, 60), lead(50, null)], now)).toEqual({ minutes: 15, count: 3 });
    expect(medianFirstReplyMinutes([], now)).toEqual({ minutes: null, count: 0 });
  });
});

describe("counting messages and Telegram reminders (database)", () => {
  it("WhatsApp tap and 'Followed up' within 30 minutes count as one message; reminders go once, in the daytime", async () => {
    const { saveContact, recordFollowUp, setFollowedUp, listLeads, stopFollowUps } = await import("@/lib/data/sessions");
    const { remindDueFollowUps } = await import("@/lib/follow-up-reminders");
    const id = crypto.randomUUID();
    expect(await saveContact(id, "owner-1", "9876543210", "Asha")).toBe(true);
    let lead = (await listLeads()).find((l) => l.id === id)!;
    expect(lead.leadAt).toBeInstanceOf(Date);
    expect(lead.followUpCount).toBe(0);

    await recordFollowUp(id); // dashboard WhatsApp tap
    await setFollowedUp(id, true); // then "Followed up": same message
    lead = (await listLeads()).find((l) => l.id === id)!;
    expect(lead.followUpCount).toBe(1);
    expect(lead.followedUpAt).toBeInstanceOf(Date);
    expect(lead.firstFollowUpAt).toBeInstanceOf(Date);

    // 5 hours later, in the daytime in India: message 2 is due and reminded once.
    const later = new Date(lead.lastFollowUpAt!.getTime() + 5 * H);
    const ist = new Date(later.getTime() + 5.5 * H);
    const daytime = new Date(later.getTime() + ((12 - ist.getUTCHours() + 24) % 24) * H); // 12:xx in India, still past due
    expect(await remindDueFollowUps(daytime)).toBe(1);
    expect(telegramSend).toHaveBeenCalledTimes(1);
    expect(String((telegramSend.mock.calls[0] as unknown[])[2])).toContain("Asha · +91 98765 43210 — message 2 of 4");
    expect(await remindDueFollowUps(daytime)).toBe(0); // not twice
    // At night nothing is sent.
    const night = new Date(daytime.getTime() + 12 * H);
    telegramSend.mockClear();
    await recordFollowUp(id); // message 2 sent (count 2)
    expect(await remindDueFollowUps(new Date(night.getTime() + 30 * H))).toBe(0);

    // Stop reminders: nothing more is due.
    await stopFollowUps(id);
    lead = (await listLeads()).find((l) => l.id === id)!;
    expect(lead.followUpStoppedAt).toBeInstanceOf(Date);
    expect(await remindDueFollowUps(new Date(daytime.getTime() + 100 * H))).toBe(0);
  }, 60_000);

  it("a paid shop order from another browser, same WhatsApp number, ends the sequence (order #00027)", async () => {
    const { saveContact, recordFollowUp, listLeads } = await import("@/lib/data/sessions");
    const { createOrder } = await import("@/lib/data/orders");
    const { followUpStateOf, nextFollowUpStep } = await import("@/lib/follow-up");
    const { remindDueFollowUps } = await import("@/lib/follow-up-reminders");
    const id = crypto.randomUUID();
    await saveContact(id, "owner-2", "9910000027", "Shiv");
    await recordFollowUp(id);
    // Another number's order and an order before the chat don't count.
    await createOrder({ id: crypto.randomUUID(), source: "shop", sessionId: null, imageUrl: "/brand/mark.svg", productId: "couple-figurine", productName: "Couple figurine", sizeId: "15cm", sizeLabel: "Standard · 15 cm", priceInr: 6999, whatsapp: "9910000099", status: "paid", paidAt: new Date() });
    let lead = (await listLeads()).find((l) => l.id === id)!;
    expect(lead.latestOrder).toBeNull();
    expect(nextFollowUpStep(followUpStateOf(lead))).toBe(2);

    const orderId = crypto.randomUUID();
    await createOrder({ id: orderId, source: "shop", sessionId: null, imageUrl: "/brand/mark.svg", productId: "couple-figurine", productName: "Couple figurine", sizeId: "15cm", sizeLabel: "Standard · 15 cm", priceInr: 6999, whatsapp: "+91 99100 00027", status: "paid", paidAt: new Date() });
    lead = (await listLeads()).find((l) => l.id === id)!;
    expect(lead.latestOrder).toMatchObject({ id: orderId, status: "paid" });
    expect(lead.orderCount).toBe(1);
    expect(followUpStateOf(lead).paid).toBe(true);
    expect(nextFollowUpStep(followUpStateOf(lead))).toBeNull();
    telegramSend.mockClear();
    await remindDueFollowUps(new Date(Date.now() + 5 * H));
    expect(JSON.stringify(telegramSend.mock.calls)).not.toContain("Shiv");
  }, 60_000);
});
