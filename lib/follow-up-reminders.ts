import "server-only";
import { alertsConnected, getAlertsConfig, siteUrl, telegramSend } from "@/lib/alerts";
import { listLeads, markFollowUpReminded, type Lead } from "@/lib/data/sessions";
import { FOLLOW_UP_STEPS, followUpDueNow, followUpStateOf, nextFollowUpStep } from "@/lib/follow-up";
import { errStr, log } from "@/lib/log";
import { formatPhone } from "@/lib/utils";

/**
 * Telegram nudge when message 2, 3 or 4 of a lead's follow-up sequence is due
 * (owner said "Yes" to the sales plan's follow-up tools, 11 Nov 2026). Message
 * 1 already has its own alert ("Designs ready"). Each message is reminded about
 * once, and only between 9:00 and 21:30 India time.
 */
const MAX_LINES = 15;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Hour of the day in India (0–24, with fractions). */
export function istHour(now = new Date()): number {
  const ist = new Date(now.getTime() + 5.5 * 3_600_000);
  return ist.getUTCHours() + ist.getUTCMinutes() / 60;
}

/** Leads whose next message (2–4) is due and hasn't been reminded about yet. */
export function dueFollowUps(leads: Lead[], now = new Date()): { lead: Lead; step: number }[] {
  return leads
    .filter((l) => l.whatsapp)
    .map((lead) => ({ lead, state: followUpStateOf(lead) }))
    .filter(({ state }) => followUpDueNow(state, now))
    .map(({ lead, state }) => ({ lead, step: nextFollowUpStep(state)! }))
    .filter(({ lead, step }) => step >= 2 && lead.followUpReminded < step);
}

export function dueFollowUpsMessage(due: { lead: Lead; step: number }[]): string {
  const lines = due
    .slice(0, MAX_LINES)
    .map(({ lead, step }) => `• ${esc(lead.customerName || "Customer")} · ${formatPhone(lead.whatsapp)} — message ${step} of ${FOLLOW_UP_STEPS}`);
  const more = due.length > MAX_LINES ? `\n…and ${due.length - MAX_LINES} more` : "";
  return `⏰ <b>${due.length} follow-up${due.length === 1 ? "" : "s"} due</b>\n${lines.join("\n")}${more}\n\nOpen the Dashboard and tap WhatsApp on each — the message is ready.`;
}

/** Sends one Telegram reminder for everything due now. Returns how many leads it covered. */
export async function remindDueFollowUps(now = new Date()): Promise<number> {
  const hour = istHour(now);
  if (hour < 9 || hour >= 21.5) return 0;
  const c = await getAlertsConfig();
  if (!alertsConnected(c)) return 0;
  const due = dueFollowUps(await listLeads(), now);
  if (!due.length) return 0;
  const dashboard = siteUrl("/admin");
  const ok = await telegramSend(c.telegramBotToken, c.telegramChatId, dueFollowUpsMessage(due), {
    buttons: /^https:\/\//.test(dashboard) ? [[{ text: "📋 Open Dashboard", url: dashboard }]] : undefined,
  });
  if (!ok) return 0;
  for (const step of new Set(due.map((d) => d.step))) {
    await markFollowUpReminded(due.filter((d) => d.step === step).map((d) => d.lead.id), step);
  }
  return due.length;
}

let started = false;

/** Checks every 15 minutes while the site runs (started from instrumentation.ts). */
export function startFollowUpReminders(): void {
  if (started) return;
  started = true;
  const run = () =>
    remindDueFollowUps().catch((err) => {
      log("warn", "follow_up_reminders_failed", { err: errStr(err) });
    });
  setTimeout(run, 2 * 60_000).unref?.();
  setInterval(run, 15 * 60_000).unref?.();
}
