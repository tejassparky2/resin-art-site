import "server-only";
import { errStr, log } from "@/lib/log";

/**
 * Sending email from support@yours3dindia.com through Brevo (owner, 18 Dec 2026:
 * "I need to send customer mail updates on order production shipping delivery").
 * Oracle blocks outgoing port 25, so mail goes out over Brevo's HTTPS API.
 * The domain is authenticated in Brevo (DKIM + DMARC in Cloudflare DNS);
 * incoming mail to support@ still goes through Cloudflare Email Routing.
 *
 * Set on the server only: BREVO_API_KEY, and optionally EMAIL_FROM
 * (default support@yours3dindia.com) and EMAIL_FROM_NAME. Without the key
 * nothing is sent, so other copies of the site (Sparky3D) stay quiet.
 */
export type Email = { to: string; toName?: string; subject: string; html: string; text: string; tags?: string[] };

export function emailConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY?.trim());
}

export function emailFrom(brandName: string): { email: string; name: string } {
  return {
    email: process.env.EMAIL_FROM?.trim() || "support@yours3dindia.com",
    name: process.env.EMAIL_FROM_NAME?.trim() || brandName || "Yours3D",
  };
}

/** A plain address check, the same strictness as the checkout's. */
export function isEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 120 && /^[^\s@<>"]+@[^\s@<>"]+\.[A-Za-z]{2,}$/.test(value.trim());
}

/** Sends one email. Never throws: false when it wasn't sent. */
export async function sendEmail(mail: Email, brandName: string): Promise<boolean> {
  const key = process.env.BREVO_API_KEY?.trim();
  if (!key || !isEmail(mail.to)) return false;
  const from = emailFrom(brandName);
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: from,
        replyTo: { email: from.email, name: from.name },
        to: [{ email: mail.to.trim(), ...(mail.toName ? { name: mail.toName.slice(0, 80) } : {}) }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
        ...(mail.tags?.length ? { tags: mail.tags } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      log("warn", "email.failed", { status: res.status, body: (await res.text()).slice(0, 300), tags: mail.tags });
      return false;
    }
    log("info", "email.sent", { tags: mail.tags });
    return true;
  } catch (err) {
    log("warn", "email.failed", { error: errStr(err), tags: mail.tags });
    return false;
  }
}
