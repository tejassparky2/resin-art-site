import "server-only";
import { eq } from "drizzle-orm";
import { alertsConnected, EMPTY_ALERTS, siteUrl, telegramCall, telegramSend, webhookSecret, type AlertsConfig, type TgKeyboard } from "@/lib/alerts";
import { claimPrintNotice, listPrintJobs, releasePrintNotice } from "@/lib/data/print-jobs";
import { listFilaments, updateFilament } from "@/lib/data/filament";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { gramsLabel, neededForQueue, openAmount, sealedAmount, stockStatus, type Filament, type StockStatus } from "@/lib/filament";
import { errStr, log } from "@/lib/log";
import { clockTime, dueNotices, hoursLabel, isActiveJob, queueFor, swapText, type PrintJob, type PrintNotice, type PrintPiece } from "@/lib/print-queue";

/**
 * Telegram messages about prints, from their own bot (owner, 17 Dec 2026:
 * "don't use the same, a separate bot for print monitor"). The orders and
 * follow-up bot (lib/alerts.ts) keeps its own settings row and webhook.
 */
export type PrintBotConfig = Pick<AlertsConfig, "telegramBotToken" | "telegramBotUsername" | "telegramChatId" | "telegramWebhookUrl">;
const EMPTY: PrintBotConfig = { telegramBotToken: EMPTY_ALERTS.telegramBotToken, telegramBotUsername: "", telegramChatId: "", telegramWebhookUrl: "" };
const KEY = "print-bot";

export async function getPrintBot(): Promise<PrintBotConfig> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return { ...EMPTY, ...((row?.value as Partial<PrintBotConfig>) ?? {}) };
}

export async function savePrintBot(patch: Partial<PrintBotConfig>): Promise<PrintBotConfig> {
  const db = await getDb();
  const next = { ...(await getPrintBot()), ...patch };
  await db.insert(settings).values({ key: KEY, value: next }).onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}

export const printBotConnected = (c: PrintBotConfig) => alertsConnected({ ...EMPTY_ALERTS, ...c });

/** Let Telegram send button taps to the site. Never throws; returns whether taps work. */
export async function connectPrintWebhook(c: PrintBotConfig): Promise<boolean> {
  const url = siteUrl("/api/telegram/print-webhook");
  // Telegram only calls https sites; the local fake used by the tests is the exception.
  if (!printBotConnected(c) || !(url.startsWith("https://") || (process.env.TELEGRAM_API_BASE && url.startsWith("http")))) return false;
  if (c.telegramWebhookUrl === url) return true;
  try {
    const r = await telegramCall(c.telegramBotToken, "setWebhook", { url, secret_token: webhookSecret(c.telegramBotToken), allowed_updates: ["callback_query"] });
    if (r.ok) await savePrintBot({ telegramWebhookUrl: url });
    else log("warn", "print_webhook_failed", { err: r.description });
    return r.ok;
  } catch (err) {
    log("warn", "print_webhook_failed", { err: errStr(err) });
    return false;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function openQueueButton(jobKey?: string): TgKeyboard {
  const url = siteUrl(`/admin/print${jobKey ? `#job-${jobKey}` : ""}`);
  return /^https?:\/\//.test(url) ? [[{ text: "🖨 Open print queue", url }]] : [];
}

/** Times come from the slicer, so it says "should". */
export function printNoticeText(job: PrintJob, piece: PrintPiece, n: PrintNotice, jobs: PrintJob[]): string {
  const name = `<b>${esc(job.pieces.length > 1 ? `${job.name}: ${piece.name}` : job.name)}</b>`;
  if (n.kind === "finish") {
    const next = piece.printer ? queueFor(jobs, piece.printer, ["ready"])[0] : undefined;
    const about = next && [next.piece.hours ? hoursLabel(next.piece.hours) : "", next.piece.pauses.length ? `${next.piece.pauses.length} pause${next.piece.pauses.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ");
    return [
      `✅ ${name} should be finished (${clockTime(n.at)}).`,
      piece.printer && (next ? `Next on ${piece.printer}: ${esc(`${next.job.name}: ${next.piece.name}`)}${about ? ` (${about})` : ""}` : `Nothing else is ready for ${piece.printer} yet.`),
    ].filter(Boolean).join("\n");
  }
  const swap = esc(swapText(n.pause));
  return `⏸ ${name} should be paused now (${clockTime(n.at)}).${swap ? `\n${swap}` : ""}\nTap Continued when it prints again. Without it the next pause and finish messages can't come.`;
}

export function printNoticeButtons(job: PrintJob, piece: PrintPiece, n: PrintNotice): TgKeyboard {
  const tap = n.kind === "finish" ? { text: "✅ Printed", callback_data: `p:${piece.id}` } : { text: "▶️ Continued", callback_data: `c:${piece.id}:${n.pause.h}` };
  return [[tap], ...openQueueButton(job.key)];
}

/** Sends what is due, each message once. Returns how many were sent. */
export async function sendPrintNotices(now = new Date()): Promise<number> {
  const bot = await getPrintBot();
  if (!printBotConnected(bot)) return 0;
  const jobs = await listPrintJobs();
  let sent = 0;
  for (const job of jobs.filter(isActiveJob)) {
    for (const piece of job.pieces) {
      for (const n of dueNotices(piece, now)) {
        if (!(await claimPrintNotice(piece.id, n.key))) continue;
        const ok = await telegramSend(bot.telegramBotToken, bot.telegramChatId, printNoticeText(job, piece, n, jobs), { buttons: printNoticeButtons(job, piece, n) });
        if (ok) sent++;
        else await releasePrintNotice(piece.id, n.key); // tried again a minute later
      }
    }
  }
  return sent;
}

/** Colours that became short or low since the last message, in one message (owner, 17 Dec 2026). Each is told once until it's fine again. */
export async function sendStockWarnings(): Promise<number> {
  const bot = await getPrintBot();
  if (!printBotConnected(bot)) return 0;
  const [stock, jobs] = await Promise.all([listFilaments(), listPrintJobs()]);
  const need = neededForQueue(jobs);
  const fresh: { f: Filament; status: StockStatus }[] = [];
  for (const f of stock) {
    const status = stockStatus(f, need[f.name] ?? 0);
    const bad = status === "short" || status === "low";
    if (bad && f.lowSent !== status) fresh.push({ f, status });
    else if (!bad && f.lowSent) await updateFilament(f.id, { lowSent: null });
  }
  if (!fresh.length) return 0;
  const lines = fresh.map(({ f, status }) => {
    const open = openAmount(f);
    const sealed = sealedAmount(f);
    const have = gramsLabel({ grams: open.grams + sealed.grams, about: open.about || sealed.about });
    return `• <b>${esc(f.name)}</b>: ${have} left${status === "short" ? `, ${Math.ceil(need[f.name] ?? 0)} g needed for the queue` : ""}`;
  });
  const url = siteUrl("/admin/filament");
  const ok = await telegramSend(bot.telegramBotToken, bot.telegramChatId, `🧵 <b>Filament running low</b>\n${lines.join("\n")}`, { buttons: /^https?:\/\//.test(url) ? [[{ text: "🧵 Open filament", url }]] : [] });
  if (!ok) return 0;
  for (const { f, status } of fresh) await updateFilament(f.id, { lowSent: status });
  return fresh.length;
}

let started = false;

/** Checks every minute while the site runs (started from instrumentation.ts). */
export function startPrintAlerts(): void {
  if (started) return;
  started = true;
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await sendPrintNotices();
      await sendStockWarnings();
    } catch (err) {
      log("warn", "print_alerts_failed", { err: errStr(err) });
    } finally {
      busy = false;
    }
  };
  // Tests check every second.
  setInterval(run, Number(process.env.PRINT_ALERTS_TICK_MS) || 60_000).unref?.();
}
