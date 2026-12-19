import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { telegramAnswerButton, telegramSetButtons, webhookSecret } from "@/lib/alerts";
import { continuePause, getPrintPiece, setPieceState } from "@/lib/data/print-jobs";
import { getPrintBot, openQueueButton, printBotConnected } from "@/lib/print-alerts";
import { clockTime, printTimes } from "@/lib/print-queue";
import { UUID_RE } from "@/lib/utils";

/**
 * Taps under the print bot's messages: "Continued" and "Printed" (owner,
 * 17 Dec 2026). Only Telegram knows the secret header, and only the owner's
 * own chat is listened to.
 */
type Tap = { id: string; data?: string; message?: { message_id: number; chat?: { id: number } } };
const ok = () => new Response("ok");

export async function POST(req: Request) {
  const bot = await getPrintBot();
  if (!printBotConnected(bot)) return ok();
  const got = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const want = Buffer.from(webhookSecret(bot.telegramBotToken));
  if (got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Forbidden", { status: 403 });

  const tap = ((await req.json().catch(() => null)) as { callback_query?: Tap } | null)?.callback_query;
  if (!tap?.message || String(tap.message.chat?.id) !== bot.telegramChatId) return ok();
  const [kind, id = "", h = ""] = (tap.data ?? "").split(":");
  const piece = UUID_RE.test(id) ? await getPrintPiece(id) : null;

  let toast = "That part isn't in the print queue any more.";
  let done = false;
  if (piece && kind === "p") {
    // An old message must not finish a print that was started again or moved back.
    done = piece.state === "printing" && (await setPieceState(id, "printed"));
    toast = done ? "✅ Marked printed" : piece.state === "printed" ? "Already marked printed" : "This part isn't marked printing any more.";
  } else if (piece && kind === "c") {
    const error = piece.resumes.some((r) => r.h === Number(h)) ? "Already marked continued." : await continuePause(id, Number(h), new Date());
    done = !error;
    const times = done ? printTimes((await getPrintPiece(id))!) : null;
    toast = error ?? (times?.next ? `▶️ Continued. Next pause ${clockTime(times.next.at)}` : times?.finish ? `▶️ Continued. Should finish ${clockTime(times.finish)}` : "▶️ Continued");
  }
  if (done) {
    revalidatePath("/admin/print");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/filament");
    await telegramSetButtons(bot.telegramBotToken, bot.telegramChatId, tap.message.message_id, [[{ text: toast, callback_data: "done" }], ...openQueueButton()]);
  }
  await telegramAnswerButton(bot.telegramBotToken, tap.id, kind === "done" ? "Done already" : toast);
  return ok();
}
