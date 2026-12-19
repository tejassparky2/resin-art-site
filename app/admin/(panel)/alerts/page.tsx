import { Suspense } from "react";
import { BellRing, CheckCircle2, ExternalLink, Mail, Reply } from "lucide-react";
import { disconnectAlertsAction } from "@/app/admin/actions";
import {
  ConfirmAction,
  DetectChatButton,
  NotifyLeadsForm,
  OrderEmailsForm,
  TelegramTokenForm,
  TestAlertButton,
  TestOrderEmailForm,
} from "@/components/admin/forms";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { alertsConnected, getAlertsConfig, telegramWebhookStatus, type AlertsConfig } from "@/lib/alerts";
import { emailConfigured, emailFrom } from "@/lib/email";
import { getOrderEmailsConfig } from "@/lib/order-emails";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold",
          done ? "bg-mint text-white" : "bg-primary-soft text-primary",
        )}
      >
        {done ? <CheckCircle2 className="size-5" /> : n}
      </span>
      <div className="min-w-0 flex-1 space-y-3 pb-2">
        <p className="font-bold">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** Replying to an alert in Telegram marks the customer followed up; shows whether Telegram can reach the site. */
async function RepliesStatus({ c }: { c: AlertsConfig }) {
  const status = await telegramWebhookStatus(c);
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-muted px-3.5 py-3 text-sm" data-testid="telegram-replies">
      <Reply className="mt-0.5 size-4 shrink-0 text-primary" />
      <span>
        Alerts come with buttons: <b>💬 WhatsApp</b> opens the chat with your usual message ready, and <b>✅ Followed up</b> marks that
        customer done on the Dashboard (tap again to undo). Replying to an alert works too.{" "}
        {status === null ? (
          <span className="text-muted-foreground">The Followed up button switches on with the next alert.</span>
        ) : status.ok ? (
          <span className="font-semibold text-mint">Buttons are working.</span>
        ) : (
          <span className="font-semibold text-destructive">Taps aren&apos;t reaching the site: {status.error}</span>
        )}
      </span>
    </p>
  );
}

export default async function AdminAlerts() {
  const c = await getAlertsConfig();
  const connected = alertsConnected(c);
  const emails = await getOrderEmailsConfig();
  const mailReady = emailConfigured();
  const from = emailFrom("Yours3D");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold tracking-wider text-accent uppercase">Alerts</p>
          <h1 className="text-3xl font-extrabold">Phone alerts</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Get an instant Telegram message on your phone for every new order, every payment, and every customer who asks for a human —
            even when the admin panel is closed. Free, takes two minutes.
          </p>
        </div>
        {connected ? (
          <Badge tone="mint"><BellRing /> Alerts on</Badge>
        ) : (
          <Badge tone="sun">Not set up</Badge>
        )}
      </div>

      <ol className="space-y-6 rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
        <Step n={1} done={Boolean(c.telegramBotToken)} title="Create your alert bot">
          <p className="text-sm text-muted-foreground">
            In Telegram, open <b>@BotFather</b>, send <span className="font-mono">/newbot</span>, choose any name (e.g. “Sparky Orders”) and a
            username ending in “bot”. BotFather replies with a token — paste it here.
          </p>
          <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "sm")}>
            Open @BotFather <ExternalLink />
          </a>
          <TelegramTokenForm connectedAs={c.telegramBotUsername} />
        </Step>

        <Step n={2} done={Boolean(c.telegramChatId)} title="Say hello to your bot">
          {c.telegramBotUsername ? (
            <>
              <p className="text-sm text-muted-foreground">
                Open your bot and press <b>Start</b> (or send “hi”) from the phone where you want alerts, then click connect.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <a href={`https://t.me/${c.telegramBotUsername}`} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "sm")}>
                  Open @{c.telegramBotUsername} <ExternalLink />
                </a>
                <DetectChatButton />
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Finish step 1 first.</p>
          )}
        </Step>

        <Step n={3} done={connected} title="Choose what to hear about">
          {connected ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                You&apos;ll always get: <b>new orders</b>, <b>payments received</b> and <b>customers asking for a human</b>.
              </p>
              <NotifyLeadsForm notifyLeads={c.notifyLeads} />
              <Suspense fallback={null}>
                <RepliesStatus c={c} />
              </Suspense>
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <TestAlertButton />
                <ConfirmAction action={disconnectAlertsAction} confirm="Turn off phone alerts?" className="text-destructive">
                  Turn off alerts
                </ConfirmAction>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Available once your phone is connected.</p>
          )}
        </Step>
      </ol>

      <section className="space-y-4 rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-soft)]" data-testid="order-emails">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-extrabold"><Mail className="size-5 text-primary" /> Customer emails</h2>
          {!mailReady ? (
            <Badge tone="sun">Not connected</Badge>
          ) : emails.enabled ? (
            <Badge tone="mint">On</Badge>
          ) : (
            <Badge tone="sun">Off</Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Customers who gave an email get an update from <b>{from.email}</b> when the order is paid, when printing starts (status In production),
          when it ships (with the courier and tracking number from the order&apos;s Shipping box) and when it&apos;s delivered (with a review
          link). Each email goes once per order. Replies come to the same inbox.
        </p>
        {mailReady ? (
          <div className="space-y-4">
            <OrderEmailsForm enabled={emails.enabled} />
            <div className="border-t border-border pt-4">
              <TestOrderEmailForm />
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Email sending isn&apos;t connected on this server yet.</p>
        )}
      </section>
    </div>
  );
}
