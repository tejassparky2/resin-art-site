import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  alertsConnected,
  followUpButton,
  getAlertsConfig,
  telegramAnswerButton,
  telegramSend,
  telegramSetButtons,
  webhookSecret,
  type TgKeyboard,
} from "@/lib/alerts";
import { getSession, setFollowedUp } from "@/lib/data/sessions";
import { sessionIdFromAlertText } from "@/lib/follow-up";

/**
 * Telegram → website (owner, 4 Nov 2026). The "✅ Followed up" button under an
 * alert marks that customer followed up on the Dashboard (tap again to undo),
 * and so does replying to the alert ("undo" puts them back). Only Telegram
 * knows the secret header, and only the owner's own chat is listened to.
 */
type TgMessage = {
  message_id: number;
  chat?: { id: number };
  text?: string;
  caption?: string;
  entities?: { type: string; url?: string }[];
  reply_to_message?: TgMessage;
  reply_markup?: { inline_keyboard?: TgKeyboard };
};
type TgCallback = { id: string; data?: string; message?: TgMessage };

const ok = () => new Response("ok");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sameSecret(got: string, want: string): boolean {
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function mark(sessionId: string, done: boolean): Promise<boolean> {
  if (!UUID_RE.test(sessionId) || !(await getSession(sessionId))) return false;
  await setFollowedUp(sessionId, done);
  revalidatePath("/admin");
  return true;
}

export async function POST(req: Request) {
  const c = await getAlertsConfig();
  if (!alertsConnected(c)) return ok();
  if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token") ?? "", webhookSecret(c.telegramBotToken))) {
    return new Response("Forbidden", { status: 403 });
  }
  const update = (await req.json().catch(() => null)) as { message?: TgMessage; callback_query?: TgCallback } | null;

  // A tap on "✅ Followed up" / "↩️ undo".
  const cb = update?.callback_query;
  if (cb) {
    const alert = cb.message;
    if (!alert || String(alert.chat?.id) !== c.telegramChatId) return ok();
    const [kind, sessionId = ""] = (cb.data ?? "").split(":");
    const done = kind === "fu";
    if ((kind !== "fu" && kind !== "un") || !(await mark(sessionId, done))) {
      await telegramAnswerButton(c.telegramBotToken, cb.id, "This customer chat wasn't found.");
      return ok();
    }
    // Swap only the follow-up button; WhatsApp / Open chat stay.
    const rows = (alert.reply_markup?.inline_keyboard ?? []).map((row) =>
      row.map((b) => ("callback_data" in b && b.callback_data.endsWith(sessionId) ? followUpButton(sessionId, done) : b)),
    );
    await telegramSetButtons(c.telegramBotToken, c.telegramChatId, alert.message_id, rows);
    await telegramAnswerButton(c.telegramBotToken, cb.id, done ? "✅ Marked followed up on the website" : "↩️ Back in “Next to contact”");
    return ok();
  }

  const msg = update?.message;
  if (!msg || String(msg.chat?.id) !== c.telegramChatId) return ok();
  const answer = (html: string) => telegramSend(c.telegramBotToken, c.telegramChatId, html, { replyTo: msg.message_id });

  const replied = msg.reply_to_message;
  if (!replied) {
    if (msg.text && !msg.text.startsWith("/")) await answer("Tap <b>✅ Followed up</b> under an alert (or reply to the alert) to mark that customer followed up.");
    return ok();
  }
  const id = sessionIdFromAlertText([replied.text, replied.caption, ...(replied.entities ?? []).map((e) => e.url)].filter(Boolean).join("\n"));
  const undo = /^\s*(undo|not yet|pending|unmark|reopen)\b/i.test(msg.text ?? "");
  if (!id || !(await mark(id, !undo))) {
    await answer("This alert isn't linked to a customer chat, so there's nothing to mark.");
    return ok();
  }
  await answer(undo ? "↩️ Moved back to “Next to contact” on the website." : "✅ Marked as followed up on the website.");
  return ok();
}
