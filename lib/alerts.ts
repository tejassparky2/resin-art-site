import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { getSettings } from "@/lib/data/site";
import { followUpLink } from "@/lib/follow-up";
import { errStr, log } from "@/lib/log";
import { formatInr, formatPhone, orderNo } from "@/lib/utils";

/**
 * Instant owner alerts on Telegram (free, works on any phone). Configured in
 * /admin/alerts and stored in its own settings row, so the bot token never
 * travels with the public site settings. Every function here is best-effort:
 * an alert failing must never break an order.
 */
export type AlertsConfig = {
  telegramBotToken: string;
  telegramBotUsername: string;
  telegramChatId: string;
  notifyLeads: boolean;
  /** Where Telegram sends the owner's replies (set automatically; see ensureTelegramWebhook). */
  telegramWebhookUrl: string;
};

export const EMPTY_ALERTS: AlertsConfig = {
  telegramBotToken: "",
  telegramBotUsername: "",
  telegramChatId: "",
  notifyLeads: false,
  telegramWebhookUrl: "",
};

const KEY = "alerts";

export async function getAlertsConfig(): Promise<AlertsConfig> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return { ...EMPTY_ALERTS, ...((row?.value as Partial<AlertsConfig>) ?? {}) };
}

export async function saveAlertsConfig(patch: Partial<AlertsConfig>): Promise<AlertsConfig> {
  const db = await getDb();
  const next = { ...(await getAlertsConfig()), ...patch };
  await db
    .insert(settings)
    .values({ key: KEY, value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}

export function alertsConnected(c: AlertsConfig): boolean {
  return Boolean(c.telegramBotToken && c.telegramChatId);
}

/** Telegram bot tokens look like "123456789:AA…" (digits, colon, 30+ chars). */
export function isBotToken(token: string): boolean {
  return /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(token);
}

function apiBase(): string {
  // Overridable only for automated tests (a local fake Telegram).
  return (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");
}

type TgResult<T> = { ok: boolean; result?: T; description?: string };

/** One Bot API call, for lib/print-alerts.ts too. */
export const telegramCall = (token: string, method: string, body?: Record<string, unknown>) => tg<unknown>(token, method, body);

async function tg<T>(token: string, method: string, body?: Record<string, unknown>): Promise<TgResult<T>> {
  const res = await fetch(`${apiBase()}/bot${token}/${method}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  return (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as TgResult<T>;
}

/** Validate a token; returns the bot's @username. */
export async function telegramGetMe(token: string): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  try {
    const r = await tg<{ username?: string }>(token, "getMe");
    if (r.ok && r.result?.username) return { ok: true, username: r.result.username };
    return { ok: false, error: r.description ?? "Telegram rejected this token" };
  } catch (err) {
    return { ok: false, error: `Couldn't reach Telegram (${errStr(err)})` };
  }
}

/** The most recent private chat that messaged the bot (the owner pressing Start). */
export async function telegramDetectChat(token: string): Promise<{ ok: true; chatId: string; name: string } | { ok: false; error: string }> {
  try {
    type Upd = { message?: { chat?: { id: number; type?: string; first_name?: string; username?: string } } };
    // getUpdates doesn't work while replies go to the website; they're switched back on after setup.
    await tg(token, "deleteWebhook");
    const r = await tg<Upd[]>(token, "getUpdates");
    if (!r.ok) return { ok: false, error: r.description ?? "Telegram error" };
    const chats = (r.result ?? []).map((u) => u.message?.chat).filter((c) => c && c.type === "private");
    const chat = chats.at(-1);
    if (!chat) return { ok: false, error: "No message found yet — open your bot in Telegram, press Start (or send “hi”), then try again." };
    return { ok: true, chatId: String(chat.id), name: chat.first_name ?? chat.username ?? "you" };
  } catch (err) {
    return { ok: false, error: `Couldn't reach Telegram (${errStr(err)})` };
  }
}

export async function telegramSend(token: string, chatId: string, html: string, opts: { replyTo?: number; buttons?: TgKeyboard } = {}): Promise<boolean> {
  try {
    const body = {
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...(opts.replyTo ? { reply_parameters: { message_id: opts.replyTo, allow_sending_without_reply: true } } : {}),
    };
    let r = await tg(token, "sendMessage", opts.buttons?.length ? { ...body, reply_markup: { inline_keyboard: opts.buttons } } : body);
    if (!r.ok && opts.buttons?.length) {
      // A button Telegram doesn't accept must never cost the owner the alert itself.
      log("warn", "telegram_buttons_rejected", { err: r.description });
      r = await tg(token, "sendMessage", body);
    }
    if (!r.ok) log("warn", "telegram_send_failed", { err: r.description });
    return r.ok;
  } catch (err) {
    log("warn", "telegram_send_failed", { err: errStr(err) });
    return false;
  }
}

/**
 * Send pictures (JPEG bytes) as one Telegram message: a photo, or an album
 * for several. Uploaded directly, so Telegram never has to fetch them from
 * the site. Returns the first message's id (for replies), or null.
 */
export async function telegramSendPhotos(token: string, chatId: string, photos: Buffer[], caption?: string): Promise<number | null> {
  if (!photos.length) return null;
  try {
    const form = new FormData();
    form.append("chat_id", chatId);
    const file = (b: Buffer) => new Blob([new Uint8Array(b)], { type: "image/jpeg" });
    if (photos.length === 1) {
      form.append("photo", file(photos[0]), "design.jpg");
      if (caption) {
        form.append("caption", caption);
        form.append("parse_mode", "HTML");
      }
    } else {
      const media = photos.slice(0, 10).map((_, i) => ({
        type: "photo",
        media: `attach://p${i}`,
        ...(i === 0 && caption ? { caption, parse_mode: "HTML" } : {}),
      }));
      form.append("media", JSON.stringify(media));
      photos.slice(0, 10).forEach((b, i) => form.append(`p${i}`, file(b), `design-${i + 1}.jpg`));
    }
    const method = photos.length === 1 ? "sendPhoto" : "sendMediaGroup";
    const res = await fetch(`${apiBase()}/bot${token}/${method}`, { method: "POST", body: form, signal: AbortSignal.timeout(30_000), cache: "no-store" });
    const r = (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as TgResult<{ message_id: number } | { message_id: number }[]>;
    if (!r.ok || !r.result) {
      log("warn", "telegram_photos_failed", { err: r.description });
      return null;
    }
    return Array.isArray(r.result) ? (r.result[0]?.message_id ?? null) : r.result.message_id;
  } catch (err) {
    log("warn", "telegram_photos_failed", { err: errStr(err) });
    return null;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function siteUrl(path: string): string {
  const base = process.env.SITE_URL?.replace(/\/+$/, "");
  return base ? `${base}${path}` : path;
}

// ------------------------------------------------- replies from Telegram (owner, 4 Nov 2026)
// Replying to an alert in Telegram marks that customer "followed up" on the
// Dashboard. Telegram posts the reply to /api/telegram/webhook with a secret
// header derived from the bot token, so nobody else can mark anything.

export function webhookSecret(token: string): string {
  return createHash("sha256").update(`yi3d-telegram-webhook:${token}`).digest("hex").slice(0, 48);
}

function webhookUrl(): string | null {
  const base = process.env.SITE_URL?.replace(/\/+$/, "");
  if (!base) return null;
  // Telegram only calls https sites; the local fake used by the tests is the exception.
  if (!base.startsWith("https://") && !process.env.TELEGRAM_API_BASE) return null;
  // "?v=2": registered with button taps (callback_query) too; a new tag re-registers once.
  return `${base}/api/telegram/webhook?v=2`;
}

/** Point the bot's replies at this site (once; remembered in the alerts settings). Never throws. */
export async function ensureTelegramWebhook(c: AlertsConfig): Promise<void> {
  try {
    const url = webhookUrl();
    if (!alertsConnected(c) || !url || c.telegramWebhookUrl === url) return;
    const r = await tg(c.telegramBotToken, "setWebhook", { url, secret_token: webhookSecret(c.telegramBotToken), allowed_updates: ["message", "callback_query"] });
    if (r.ok) await saveAlertsConfig({ telegramWebhookUrl: url });
    else log("warn", "telegram_webhook_failed", { err: r.description });
  } catch (err) {
    log("warn", "telegram_webhook_failed", { err: errStr(err) });
  }
}

/** After a button tap: stop the spinner (with a short toast) and swap the button. */
export async function telegramAnswerButton(token: string, callbackId: string, toast: string): Promise<void> {
  await tg(token, "answerCallbackQuery", { callback_query_id: callbackId, text: toast }).catch(() => undefined);
}

export async function telegramSetButtons(token: string, chatId: string, messageId: number, buttons: TgKeyboard): Promise<void> {
  await tg(token, "editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: buttons } }).catch(() => undefined);
}

/** Whether Telegram can reach the site with replies (for Admin -> Alerts). */
export async function telegramWebhookStatus(c: AlertsConfig): Promise<{ ok: true } | { ok: false; error: string } | null> {
  if (!alertsConnected(c) || !c.telegramWebhookUrl) return null;
  try {
    const r = await tg<{ url?: string; last_error_message?: string; last_error_date?: number }>(c.telegramBotToken, "getWebhookInfo");
    if (!r.ok || !r.result) return { ok: false, error: r.description ?? "Telegram didn't answer" };
    if (r.result.url !== c.telegramWebhookUrl) return { ok: false, error: "Replies aren't switched on yet. They will be after the next alert." };
    const recent = r.result.last_error_date && Date.now() / 1000 - r.result.last_error_date < 24 * 3600;
    return recent ? { ok: false, error: r.result.last_error_message ?? "Telegram couldn't reach the site" } : { ok: true };
  } catch (err) {
    return { ok: false, error: `Couldn't reach Telegram (${errStr(err)})` };
  }
}

export type OwnerEvent =
  | {
      type: "order";
      orderId: string;
      orderNumber?: number;
      productName: string;
      sizeLabel: string;
      priceInr: number | null;
      baseText?: string | null;
      customerName?: string | null;
      whatsapp: string;
      paymentLink: boolean;
      /** Shop (cart) orders: every line and where it ships. */
      items?: { productName: string; sizeLabel: string; qty: number; unitPriceInr: number; baseText: string; photos?: string[] }[];
      shipTo?: string;
      /** Referral used at checkout (who to reward). */
      referral?: string;
      /** Customer's "need it by" date (YYYY-MM-DD). */
      needBy?: string;
      /** Studio orders: the design chat (lets a Telegram reply mark it followed up). */
      sessionId?: string;
      /** Where the customer came from (describeSource). */
      source?: string | null;
    }
  | { type: "paid"; orderId: string; orderNumber?: number; productName: string; sizeLabel: string; priceInr: number | null; whatsapp: string }
  | { type: "handoff"; sessionId: string; reason: string; whatsapp?: string | null; customerName?: string | null; source?: string | null }
  | { type: "lead"; sessionId: string; whatsapp: string; customerName?: string | null; source?: string | null }
  /** New designs in a studio chat; the pictures go to Telegram first (owner, 9 Nov 2026). */
  | { type: "designs"; sessionId: string; images: string[]; edited?: boolean; whatsapp?: string | null; customerName?: string | null; source?: string | null }
  | { type: "chat_reply"; sessionId: string; text: string; photos: number; whatsapp?: string | null; customerName?: string | null; source?: string | null }
  | { type: "review"; rating: number; name: string; body: string; verified: boolean }
  | { type: "corporate"; company: string; name: string; phone: string; kind: string; quantity: number | null; needBy: string | null; message: string }
  | { type: "upi_claim"; orderId: string; orderNumber?: number; priceInr: number; utr: string; customerName?: string | null; whatsapp: string }
  | { type: "low_credits"; balance: number; currency: string }
  | { type: "test" };

export function formatOwnerEvent(e: OwnerEvent): string {
  const who = (name?: string | null, phone?: string | null) =>
    [name ? esc(name) : null, phone ? formatPhone(phone) : null].filter(Boolean).join(" · ") || "no contact";
  switch (e.type) {
    case "order":
      return [
        `${e.items ? "🛍 <b>New shop order</b>" : "🛒 <b>New order</b>"}${e.orderNumber ? ` ${orderNo(e.orderNumber)}` : ""}`,
        ...(e.items
          ? [
              ...e.items.map(
                (i) =>
                  `• ${esc(i.productName)} · ${esc(i.sizeLabel)} × ${i.qty} · ${formatInr(i.unitPriceInr * i.qty)}${i.baseText ? ` · base “${esc(i.baseText)}”` : ""}${i.photos?.length ? ` · 📷 ${i.photos.length} photo${i.photos.length === 1 ? "" : "s"}` : ""}`,
              ),
              `Total: ${e.priceInr ? formatInr(e.priceInr) : "quote"}`,
            ]
          : [`${esc(e.productName)} · ${esc(e.sizeLabel)} · ${e.priceInr ? formatInr(e.priceInr) : "quote"}`]),
        e.baseText && !e.items ? `Base text: “${esc(e.baseText)}”` : null,
        e.shipTo ? `Ships to: ${esc(e.shipTo)}` : null,
        e.needBy ? `📅 Needed by: <b>${esc(e.needBy)}</b>` : null,
        e.referral ? `🎁 Referral: ${esc(e.referral)}` : null,
        `Customer: ${who(e.customerName, e.whatsapp)}`,
        e.source ? `📍 From: ${esc(e.source)}` : null,
        e.paymentLink ? "Payment link sent — waiting for payment." : "Confirm & collect payment on WhatsApp.",
        e.sessionId ? `Design: ${siteUrl(`/s/${e.sessionId}`)}` : null,
        siteUrl("/admin/orders"),
      ]
        .filter(Boolean)
        .join("\n");
    case "paid":
      return [
        `✅ <b>Payment received</b>${e.orderNumber ? ` ${orderNo(e.orderNumber)}` : ""}`,
        `${esc(e.productName)} · ${esc(e.sizeLabel)} · ${e.priceInr ? formatInr(e.priceInr) : ""}`,
        `Customer: ${formatPhone(e.whatsapp)}`,
        siteUrl("/admin/orders"),
      ]
        .filter(Boolean)
        .join("\n");
    case "handoff":
      return [
        "🙋 <b>A customer wants a human</b>",
        `“${esc(e.reason)}”`,
        `Customer: ${who(e.customerName, e.whatsapp)}`,
        e.source ? `📍 From: ${esc(e.source)}` : null,
        e.whatsapp ? null : "No number yet. The studio asks them to leave one.",
        siteUrl(`/s/${e.sessionId}`),
      ]
        .filter(Boolean)
        .join("\n");
    case "chat_reply":
      return [
        "💬 <b>Customer replied in the studio chat</b>",
        e.text ? `“${esc(e.text)}”` : null,
        e.photos ? `📷 ${e.photos} photo${e.photos === 1 ? "" : "s"}` : null,
        `Customer: ${who(e.customerName, e.whatsapp)}`,
        e.source ? `📍 From: ${esc(e.source)}` : null,
        "Open the chat (signed in to Admin) to reply there.",
        siteUrl(`/s/${e.sessionId}`),
      ]
        .filter(Boolean)
        .join("\n");
    case "lead":
      return [
        "👋 <b>New lead</b>",
        `Customer: ${who(e.customerName, e.whatsapp)}`,
        e.source ? `📍 From: ${esc(e.source)}` : null,
        siteUrl(`/s/${e.sessionId}`),
      ]
        .filter(Boolean)
        .join("\n");
    case "designs":
      return [
        e.edited ? "✏️ <b>Design updated</b>" : `🎨 <b>${e.images.length > 1 ? "Designs" : "Design"} ready</b>`,
        `Customer: ${who(e.customerName, e.whatsapp)}`,
        e.source ? `📍 From: ${esc(e.source)}` : null,
        "To send the pictures: tap a photo above → Share → WhatsApp. Or tap 💬 WhatsApp: the link shows the designs too.",
        siteUrl(`/s/${e.sessionId}`),
      ]
        .filter(Boolean)
        .join("\n");
    case "upi_claim":
      return [
        "💸 <b>Customer says they paid by UPI</b>",
        `Order ${e.orderNumber ? orderNo(e.orderNumber) : `#${e.orderId.slice(0, 8)}`} · ${formatInr(e.priceInr)}`,
        `UTR / transaction ID: <code>${esc(e.utr)}</code>`,
        `Customer: ${who(e.customerName, e.whatsapp)}`,
        "Check it in your bank/UPI app, then mark the order Paid:",
        siteUrl("/admin/orders"),
      ].join("\n");
    case "review":
      return [
        `⭐ <b>New review</b> — ${"★".repeat(e.rating)}${"☆".repeat(5 - e.rating)}${e.verified ? " · verified buyer" : ""}`,
        `“${esc(e.body.length > 300 ? `${e.body.slice(0, 300)}…` : e.body)}” — ${esc(e.name)}`,
        "Approve it to show it on the site:",
        siteUrl("/admin/reviews"),
      ].join("\n");
    case "corporate":
      return [
        e.company ? `🏢 <b>Corporate enquiry</b> — ${esc(e.company)}` : "🏢 <b>Bulk enquiry</b>",
        `${esc(e.name)} · ${formatPhone(e.phone)}`,
        `${e.quantity ?? "?"} × ${esc(e.kind || "pieces")}${e.needBy ? ` · needed by ${e.needBy}` : ""}`,
        ...(e.message ? [`“${esc(e.message.length > 300 ? `${e.message.slice(0, 300)}…` : e.message)}”`] : []),
        `Reply on WhatsApp: https://wa.me/${e.phone}`,
        siteUrl("/admin/corporate"),
      ].join("\n");
    case "low_credits":
      return [
        `🪫 <b>fal.ai credits are low</b> — ${e.currency} ${e.balance.toFixed(2)} left`,
        "When they run out, the design studio can't make previews. Top up under Billing:",
        "https://fal.ai/dashboard",
      ].join("\n");
    case "test":
      return "🔔 <b>Test alert</b>\nYour store alerts are working. You'll get a message here for new orders, payments and customers who ask for a human.";
  }
}

export type TgButton = { text: string; url: string } | { text: string; callback_data: string };
export type TgKeyboard = TgButton[][];

/** "Followed up" button data: fu:<sessionId> marks, un:<sessionId> puts back (Telegram allows 64 bytes). */
export const FOLLOW_UP_DATA = (sessionId: string, done = false) => `${done ? "un" : "fu"}:${sessionId}`;

export function followUpButton(sessionId: string, done: boolean): TgButton {
  return done ? { text: "↩️ Followed up · undo", callback_data: FOLLOW_UP_DATA(sessionId, true) } : { text: "✅ Followed up", callback_data: FOLLOW_UP_DATA(sessionId) };
}

/**
 * Buttons under an alert (owner, 4 Nov 2026): WhatsApp with the same ready
 * message as the Dashboard, the design chat / admin page, and "Followed up"
 * (only when Telegram can send the tap back to the site).
 */
export function ownerEventButtons(e: OwnerEvent, ctx: { brand?: string; followUps?: boolean } = {}): TgKeyboard {
  const brand = ctx.brand || "our studio";
  const origin = siteUrl("");
  const link = (text: string, path: string): TgButton | null => {
    const url = path.startsWith("https://") ? path : siteUrl(path);
    return /^https?:\/\//.test(url) ? { text, url } : null;
  };
  const wa = (phone: string | null | undefined, msg: Omit<Parameters<typeof followUpLink>[1], "brand" | "origin">) =>
    phone ? link("💬 WhatsApp", followUpLink(phone, { brand, origin, ...msg })) : null;
  const done = (sessionId?: string | null) => (ctx.followUps && sessionId ? followUpButton(sessionId, false) : null);
  const rows = (...r: (TgButton | null)[][]) => r.map((row) => row.filter((b): b is TgButton => b !== null)).filter((row) => row.length > 0);
  switch (e.type) {
    case "designs":
      // Message 1 of the follow-up sequence: "Your designs are ready … 1 or 2?" (owner, 11 Nov 2026).
      return rows([wa(e.whatsapp, { customerName: e.customerName, sessionId: e.sessionId, designCount: e.images.length }), link("🖼 Open chat", `/s/${e.sessionId}`)], [done(e.sessionId)]);
    case "lead":
    case "handoff":
    case "chat_reply":
      return rows([wa(e.whatsapp, { customerName: e.customerName, sessionId: e.sessionId }), link("🖼 Open chat", `/s/${e.sessionId}`)], [done(e.sessionId)]);
    case "order":
      return rows(
        [wa(e.whatsapp, { customerName: e.customerName, order: { id: e.orderId, productName: e.productName, sizeLabel: e.sizeLabel } }), link("📦 Orders", "/admin/orders")],
        [done(e.sessionId)],
      );
    case "paid":
      return rows([wa(e.whatsapp, { order: { id: e.orderId, productName: e.productName, sizeLabel: e.sizeLabel }, paid: true }), link("📦 Orders", "/admin/orders")]);
    case "upi_claim":
      return rows([link("📦 Mark it paid", "/admin/orders")]);
    case "review":
      return rows([link("⭐ Approve review", "/admin/reviews")]);
    case "corporate":
      return rows([link("💬 WhatsApp", `https://wa.me/${e.phone}`), link("🏢 Corporate", "/admin/corporate")]);
    default:
      return [];
  }
}

/** Fire-and-forget owner notification. Never throws. */
export async function notifyOwner(e: OwnerEvent): Promise<void> {
  try {
    const c = await getAlertsConfig();
    if (!alertsConnected(c)) return;
    if ((e.type === "lead" || e.type === "designs") && !c.notifyLeads) return;
    await ensureTelegramWebhook(c);
    const fresh = c.telegramWebhookUrl ? c : await getAlertsConfig();
    const { brandName } = await getSettings();
    // New designs: the pictures first, ready to share on WhatsApp, then the alert (with its buttons) under them.
    let replyTo: number | undefined;
    if (e.type === "designs") {
      const { designJpeg } = await import("@/lib/design-images");
      const origin = siteUrl("");
      const photos = (await Promise.all(e.images.slice(0, 4).map((u) => designJpeg(u, origin)))).filter((b): b is Buffer => Boolean(b));
      const caption = `${e.edited ? "✏️" : "🎨"} ${e.customerName ? esc(e.customerName) : "Customer"}${e.whatsapp ? ` · ${formatPhone(e.whatsapp)}` : ""}`;
      replyTo = (await telegramSendPhotos(c.telegramBotToken, c.telegramChatId, photos, caption)) ?? undefined;
    }
    await telegramSend(c.telegramBotToken, c.telegramChatId, formatOwnerEvent(e), {
      replyTo,
      buttons: ownerEventButtons(e, { brand: brandName, followUps: Boolean(fresh.telegramWebhookUrl) }),
    });
  } catch (err) {
    log("warn", "notify_owner_failed", { type: e.type, err: errStr(err) });
  }
}
