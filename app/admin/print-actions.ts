"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/admin-auth";
import { getAlertsConfig, isBotToken, telegramCall, telegramDetectChat, telegramGetMe, telegramSend } from "@/lib/alerts";
import { getOrder, updateOrder } from "@/lib/data/orders";
import { addPrintPiece, continuePause, createPrintJob, deletePrintJob, deletePrintPiece, getPrintJob, getPrintPiece, linkPrintJob, setPieceState, updatePrintJob, updatePrintTimes } from "@/lib/data/print-jobs";
import { connectPrintWebhook, getPrintBot, openQueueButton, printBotConnected, savePrintBot } from "@/lib/print-alerts";
import { parseIstInput, PIECE_STATES, PRINTERS, type PieceState, type Printer } from "@/lib/print-queue";
import { cleanShipBy } from "@/lib/ship-by";
import { orderNo } from "@/lib/utils";

/** Owner's taps in Admin → Print queue and in an order's box. */
type Result = { error?: string };
const refresh = () => {
  revalidatePath("/admin/print");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/filament");
};
const printerOf = (raw: unknown): Printer | null => ((PRINTERS as readonly unknown[]).includes(raw) ? (raw as Printer) : null);

export async function setPieceStateAction(pieceId: string, state: string): Promise<Result> {
  await requireAdmin();
  if (!(PIECE_STATES as readonly string[]).includes(state)) return { error: "Unknown status." };
  if (!(await setPieceState(String(pieceId), state as PieceState))) return { error: "That piece was removed. Reload the page." };
  refresh();
  return {};
}

const inFuture = (d: Date) => d.getTime() > Date.now() + 2 * 60_000;

/** The print failed: take off what it used (grams per colour), count the hours it ran, and put the part back to ready. */
export async function failPieceAction(pieceId: string, used: Record<string, string>, ranHours: string): Promise<Result> {
  await requireAdmin();
  const piece = await getPrintPiece(String(pieceId));
  if (!piece || piece.state !== "printing") return { error: "This part isn't marked printing any more. Reload the page." };
  const grams: Record<string, number> = {};
  for (const colour of Object.keys(piece.grams)) {
    const n = Number(String(used?.[colour] ?? "").trim() || 0);
    if (!Number.isFinite(n) || n < 0 || n > 20_000) return { error: `Type the grams for ${colour}, e.g. 40.` };
    grams[colour] = n;
  }
  const hours = Number(String(ranHours ?? "").trim() || 0);
  if (!Number.isFinite(hours) || hours < 0 || hours > 500) return { error: "Type the hours it printed, e.g. 4.5." };
  await setPieceState(piece.id, "ready", { grams, hours });
  refresh();
  return {};
}

/** He tapped Start late: the real start time, so the alarms are right. */
export async function setPieceStartAction(pieceId: string, raw: string): Promise<Result> {
  await requireAdmin();
  const at = parseIstInput(String(raw));
  if (!at) return { error: "Pick the date and time." };
  if (inFuture(at)) return { error: "That time is still to come." };
  const error = await updatePrintTimes(String(pieceId), (p) => {
    if (p.resumes.some((r) => new Date(r.at) <= at)) return "A pause was already continued before that time.";
    return { startedAt: at };
  });
  if (error) return { error };
  refresh();
  return {};
}

/** The pause at `h` hours was continued now, or at `raw` (India time); "undo" takes it back. */
export async function continuePauseAction(pieceId: string, h: number, raw?: string): Promise<Result> {
  await requireAdmin();
  const at = raw === undefined ? new Date() : raw === "undo" ? null : parseIstInput(String(raw));
  if (raw !== undefined && raw !== "undo" && !at) return { error: "Pick the date and time." };
  if (at && inFuture(at)) return { error: "That time is still to come." };
  const error = await continuePause(String(pieceId), Number(h), at);
  if (error) return { error };
  refresh();
  return {};
}

export async function setJobUrgentAction(jobId: string, urgent: boolean): Promise<Result> {
  await requireAdmin();
  await updatePrintJob(String(jobId), { urgent: urgent === true });
  refresh();
  return {};
}

export async function setJobShipByAction(jobId: string, raw: string): Promise<Result> {
  await requireAdmin();
  const day = cleanShipBy(raw);
  if (raw && !day) return { error: "Pick a valid date." };
  const job = await getPrintJob(String(jobId));
  if (!job) return { error: "That job was removed. Reload the page." };
  const order = job.orderId ? await getOrder(job.orderId) : null;
  if (order) await updateOrder(order.id, { shipBy: day });
  else await updatePrintJob(job.id, { shipBy: day });
  refresh();
  return {};
}

/** Shipped: the order's own status when the job has one, else the job. */
export async function setJobShippedAction(jobId: string, shipped: boolean): Promise<Result> {
  await requireAdmin();
  const job = await getPrintJob(String(jobId));
  if (!job) return { error: "That job was removed. Reload the page." };
  const order = job.orderId ? await getOrder(job.orderId) : null;
  if (order) {
    if (!shipped) return { error: "Change the order's status in Orders." };
    if (!order.paidAt) return { error: "This order isn't paid yet. Change its status in Orders." };
    await updateOrder(order.id, { status: "shipped" });
  } else {
    await updatePrintJob(job.id, { shippedAt: shipped ? new Date() : null });
  }
  refresh();
  return {};
}

export async function linkJobAction(jobId: string, orderId: string): Promise<Result> {
  await requireAdmin();
  if (orderId && !(await getOrder(String(orderId)))) return { error: "Order not found." };
  await linkPrintJob(String(jobId), orderId ? String(orderId) : null);
  refresh();
  return {};
}

/** Put an order in the print queue: a figure on the U1 and a base on the A1 to start with. */
export async function addOrderToPrintAction(orderId: string): Promise<Result> {
  await requireAdmin();
  const order = await getOrder(String(orderId));
  if (!order) return { error: "Order not found." };
  await createPrintJob({
    name: order.productName.slice(0, 80),
    key: `order-${orderNo(order.orderNumber).slice(1)}`,
    orderId: order.id,
    pieces: [
      { name: "Figure", printer: "U1" },
      { name: "Base", printer: "A1" },
    ],
  });
  refresh();
  return {};
}

export async function addJobAction(name: string): Promise<Result> {
  await requireAdmin();
  const clean = String(name ?? "").trim().slice(0, 80);
  if (clean.length < 2) return { error: "Give it a name." };
  await createPrintJob({ name: clean, pieces: [{ name: "Figure", printer: "U1" }, { name: "Base", printer: "A1" }] });
  refresh();
  return {};
}

export async function addPieceAction(jobId: string, name: string, printer: string): Promise<Result> {
  await requireAdmin();
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) return { error: "Name the piece." };
  if (!(await getPrintJob(String(jobId)))) return { error: "That job was removed. Reload the page." };
  await addPrintPiece(String(jobId), { name: clean, printer: printerOf(printer) });
  refresh();
  return {};
}

export async function removePieceAction(pieceId: string): Promise<Result> {
  await requireAdmin();
  await deletePrintPiece(String(pieceId));
  refresh();
  return {};
}

export async function removeJobAction(jobId: string): Promise<Result> {
  await requireAdmin();
  await deletePrintJob(String(jobId));
  refresh();
  return {};
}

// ------------------------------------------------- the separate print bot on Telegram

const TEST_TEXT = "🖨 <b>Print messages are on</b>\nYou'll hear from this bot when a print should be paused for a filament change, and when a print should be finished.";

export async function savePrintBotTokenAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const token = String(form.get("token") ?? "").trim();
  if (!isBotToken(token)) return { error: "That doesn't look like a bot token. Copy the whole line BotFather sent (numbers:letters)." };
  if ((await getAlertsConfig()).telegramBotToken === token) return { error: "That's your orders bot. Make a new bot in BotFather for prints." };
  const me = await telegramGetMe(token);
  if (!me.ok) return { error: me.error };
  const now = await getPrintBot();
  if (now.telegramBotToken !== token) await savePrintBot({ telegramBotToken: token, telegramBotUsername: me.username, telegramChatId: "", telegramWebhookUrl: "" });
  revalidatePath("/admin/print");
  return { ok: true, message: `Saved @${me.username}. Now press Start in it and tap Connect.` };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState passes the previous state
export async function findPrintChatAction(_prev: FormState): Promise<FormState> {
  await requireAdmin();
  const bot = await getPrintBot();
  if (!bot.telegramBotToken) return { error: "Save the print bot's token first." };
  const chat = await telegramDetectChat(bot.telegramBotToken);
  if (!chat.ok) return { error: chat.error };
  // Finding the chat switches button taps off; switch them back on.
  const taps = await connectPrintWebhook(await savePrintBot({ telegramChatId: chat.chatId, telegramWebhookUrl: "" }));
  const sent = await telegramSend(bot.telegramBotToken, chat.chatId, TEST_TEXT, { buttons: openQueueButton() });
  revalidatePath("/admin/print");
  if (!sent) return { error: "Telegram didn't accept the message. Press Start in the bot and try again." };
  return taps ? { ok: true, message: `Print messages go to ${chat.name}.` } : { error: "Messages work, but the buttons under them couldn't be switched on. Tap Connect again." };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState passes the previous state
export async function testPrintBotAction(_prev: FormState): Promise<FormState> {
  await requireAdmin();
  const bot = await getPrintBot();
  if (!printBotConnected(bot)) return { error: "Finish the steps first." };
  await connectPrintWebhook(bot);
  return (await telegramSend(bot.telegramBotToken, bot.telegramChatId, TEST_TEXT, { buttons: openQueueButton() }))
    ? { ok: true, message: "Sent. Check Telegram." }
    : { error: "Telegram didn't accept the message. Press Start in the bot and try again." };
}

export async function disconnectPrintBotAction() {
  await requireAdmin();
  const bot = await getPrintBot();
  if (bot.telegramBotToken) await telegramCall(bot.telegramBotToken, "deleteWebhook").catch(() => undefined);
  await savePrintBot({ telegramBotToken: "", telegramBotUsername: "", telegramChatId: "", telegramWebhookUrl: "" });
  revalidatePath("/admin/print");
}
