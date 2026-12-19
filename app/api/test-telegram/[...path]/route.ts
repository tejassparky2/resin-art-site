/**
 * TEST-ONLY fake of the Telegram Bot API, used by the end-to-end tests via
 * TELEGRAM_API_BASE. Disabled (404) unless E2E_FAKE_TELEGRAM=true, which is
 * never set in production.
 */
type Sent = { bot?: string; chat_id: unknown; text: string; reply_to?: number; buttons?: unknown; message_id?: number; photos?: { type: string; bytes: number }[] };
const store = globalThis as { __fakeTelegram?: Sent[] };
const inbox = () => (store.__fakeTelegram ??= []);

function enabled() {
  return process.env.E2E_FAKE_TELEGRAM === "true";
}

async function handle(req: Request, path: string[]) {
  if (!enabled()) return new Response("Not found", { status: 404 });
  if (path[0] === "_inbox") {
    if (req.method === "DELETE") inbox().length = 0;
    return Response.json(inbox());
  }
  const [bot, method] = path;
  if (!bot?.startsWith("bot") || !bot.includes("TEST")) {
    return Response.json({ ok: false, description: "Unauthorized" }, { status: 401 });
  }
  const hooks = ((globalThis as { __fakeWebhooks?: Record<string, string> }).__fakeWebhooks ??= {});
  switch (method) {
    case "getMe":
      return Response.json({ ok: true, result: { id: 1, is_bot: true, username: "sparky_test_bot" } });
    case "getUpdates":
      return Response.json({ ok: true, result: [{ update_id: 1, message: { chat: { id: 424242, type: "private", first_name: "Owner" }, text: "/start" } }] });
    case "sendMessage": {
      const body = (await req.json()) as Sent & { reply_parameters?: { message_id: number }; reply_markup?: { inline_keyboard?: unknown } };
      inbox().push({
        bot: bot.slice(3).split(":")[0],
        chat_id: body.chat_id,
        text: body.text,
        message_id: inbox().length + 1,
        ...(body.reply_parameters ? { reply_to: body.reply_parameters.message_id } : {}),
        ...(body.reply_markup?.inline_keyboard ? { buttons: body.reply_markup.inline_keyboard } : {}),
      });
      return Response.json({ ok: true, result: { message_id: inbox().length } });
    }
    case "sendPhoto":
    case "sendMediaGroup": {
      // Pictures arrive as uploaded files (multipart); the caption sits on the first one.
      const form = await req.formData();
      const files = [...form.values()].filter((v): v is File => typeof v !== "string");
      const media = form.get("media") ? (JSON.parse(String(form.get("media"))) as { caption?: string }[]) : null;
      inbox().push({
        chat_id: form.get("chat_id"),
        text: String((media ? media[0]?.caption : form.get("caption")) ?? ""),
        message_id: inbox().length + 1,
        photos: files.map((f) => ({ type: f.type, bytes: f.size })),
      });
      const first = inbox().length;
      return Response.json({ ok: true, result: method === "sendPhoto" ? { message_id: first } : files.map((_, i) => ({ message_id: first + i })) });
    }
    case "setWebhook": {
      const body = (await req.json()) as { url: string };
      hooks[bot] = body.url;
      return Response.json({ ok: true, result: true });
    }
    case "answerCallbackQuery":
      return Response.json({ ok: true, result: true });
    case "editMessageReplyMarkup": {
      const body = (await req.json()) as { message_id: number; reply_markup?: { inline_keyboard?: unknown } };
      const m = inbox().find((x) => x.message_id === body.message_id);
      if (m) m.buttons = body.reply_markup?.inline_keyboard;
      return Response.json({ ok: true, result: true });
    }
    case "deleteWebhook":
      hooks[bot] = "";
      return Response.json({ ok: true, result: true });
    case "getWebhookInfo":
      return Response.json({ ok: true, result: { url: hooks[bot] ?? "" } });
    default:
      return Response.json({ ok: false, description: "Unknown method" }, { status: 404 });
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return handle(req, (await params).path);
}
export async function POST(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return handle(req, (await params).path);
}
export async function DELETE(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return handle(req, (await params).path);
}
