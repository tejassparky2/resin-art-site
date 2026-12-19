import { Suspense } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleDot,
  Clock3,
  MapPin,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  UserRoundCheck,
} from "lucide-react";
import { markCatalogReviewedAction, removeFalAdminKeyAction, setFollowedUpAction, stopFollowUpsAction } from "@/app/admin/actions";
import { FollowUpWhatsApp } from "@/components/admin/follow-up-whatsapp";
import { CopyTextButton } from "@/components/admin/copy-text";
import { ServerDetails, ShowMore, TapDetails } from "@/components/admin/load-on-tap";
import { AdminLive } from "@/components/admin/live";
import { ConfirmAction, FalAdminKeyForm, SubmitButton } from "@/components/admin/forms";
import { SourceBadge } from "@/components/admin/source-badge";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { llmProvider } from "@/lib/ai/model";
import { imagesConfigured } from "@/lib/ai/render";
import { listOrders } from "@/lib/data/orders";
import { adsMoney } from "@/lib/data/ads";
import { resolveRange, revenueSeries } from "@/lib/data/analytics";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { RoasTile, ROAS_RULE } from "@/components/admin/roas";
import { listLeads, type Lead } from "@/lib/data/sessions";
import { getPublishedPolicies, getSettings, listProducts } from "@/lib/data/site";
import { alertsConnected, getAlertsConfig } from "@/lib/alerts";
import { getFalBalance, LOW_CREDITS_USD, type FalBalance } from "@/lib/fal-billing";
import { CopyDesignButton } from "@/components/admin/copy-design";
import { loadMessages } from "@/lib/data/sessions";
import {
  dueLabel,
  FOLLOW_UP_STEPS,
  followUpDueAt,
  followUpDueNow,
  followUpLink,
  followUpStateOf,
  medianFirstReplyMinutes,
  nextFollowUpStep,
  quickReplies,
  type FollowUpInput,
} from "@/lib/follow-up";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { upcomingOccasions } from "@/lib/occasions";
import { shareDesignUrls } from "@/lib/workspace";
import { netValue, ORDER_STATUS_LABEL } from "@/lib/order-status";
import { paymentProvider } from "@/lib/payments";
import { serverOrigin } from "@/lib/server-origin";
import { cn, formatInr, formatIst, formatPhone, relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const needsHuman = (l: Lead) => Boolean(l.handoffAt && (!l.followedUpAt || l.handoffAt > l.followedUpAt));
/** Follow-up sequence state of a lead (lib/follow-up.ts). */
const fu = (l: Lead) => followUpStateOf(l);
// Back in the queue when they come back, or when the next follow-up message is due (owner, 11 Nov 2026).
const isPending = (l: Lead) => !l.followedUpAt || l.activityAt > l.followedUpAt || followUpDueNow(fu(l));

/** What the WhatsApp message needs besides the lead itself. */
type MessageContext = Omit<FollowUpInput, "customerName" | "sessionId" | "order" | "paid" | "step" | "designCount">;

/** Rows sent at first; the rest comes with "Show more" (owner, 17 Dec 2026: no lag). */
const FIRST = 20;
const rowsAsked = (v: string | string[] | undefined) => Math.min(Math.max(Math.trunc(Number(v)) || 0, 0), 1000);

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const pendingRows = Math.max(rowsAsked(sp.next), FIRST);
  const doneRows = rowsAsked(sp.followed); // 0 until the list is opened
  // The fal.ai balance is an outside call (up to 8 s): it streams in on its own so the page never waits for it.
  const [leads, orders, settings, origin, policies, alerts, adsToday, ads7d, adsMonth, revenueByPeriod, products] = await Promise.all([
    listLeads(),
    listOrders(500),
    getSettings(),
    serverOrigin(),
    getPublishedPolicies(),
    getAlertsConfig(),
    // Are the ads paying? (owner, 5 Nov 2026: "add ROAS % in dashboard")
    adsMoney(resolveRange("today")).catch(() => null),
    adsMoney(resolveRange("7d")).catch(() => null),
    adsMoney(resolveRange("month")).catch(() => null),
    // Daily / weekly / monthly revenue chart (owner, 8 Nov 2026).
    revenueSeries().catch(() => null),
    listProducts().catch(() => []),
  ]);
  // Message 3 says when it arrives if they order today, from the owner's delivery settings.
  const window = arrivalWindow(settings);
  const occasion = upcomingOccasions(window, new Date(), 21)[0];
  const msg: MessageContext = {
    brand: settings.brandName,
    origin,
    arrivesBy: window ? formatDay(window.to) : null,
    deliveryDays: window ? `${window.minDays}–${window.maxDays}` : null,
    occasionLine: occasion ? `For ${occasion.name}, the last order date is ${formatDay(occasion.orderBy)}.` : null,
  };
  const fromInr = (id: string) => {
    const prices = products.find((p) => p.id === id)?.sizes.map((z) => z.priceInr).filter((v): v is number => typeof v === "number") ?? [];
    return prices.length ? Math.min(...prices) : null;
  };
  const replies = quickReplies({ origin, soloFromInr: fromInr("solo-figurine"), coupleFromInr: fromInr("couple-figurine"), city: settings.city || null });
  const firstReply = medianFirstReplyMinutes(leads);
  const priority = (l: Lead) => (l.latestOrder ? 3 : needsHuman(l) ? 2 : !l.followedUpAt || l.activityAt > l.followedUpAt ? 1 : 0);
  const pending = leads.filter(isPending).sort((a, b) => priority(b) - priority(a) || b.activityAt.getTime() - a.activityAt.getTime());
  const done = leads.filter((l) => !isPending(l)).sort((a, b) => b.followedUpAt!.getTime() - a.followedUpAt!.getTime());
  // The designs to send each customer, for "Copy photo" (owner, 5 Nov 2026) — also
  // on customers already marked followed up (owner, 9 Nov 2026: the button vanished).
  const designs = new Map(
    await Promise.all(
      [...pending.slice(0, pendingRows), ...done.slice(0, doneRows)].map(async (l) => [l.id, shareDesignUrls(await loadMessages(l.id).catch(() => []))] as const),
    ),
  );

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const paidThisMonth = orders.filter((o) => o.paidAt && new Date(o.paidAt) >= monthStart);
  const revenue = paidThisMonth.reduce((sum, o) => sum + netValue(o), 0);
  const openOrders = orders.filter((o) => !["delivered", "cancelled", "refunded"].includes(o.status)).length;

  const provider = llmProvider();
  const checklist = [
    { done: settings.catalogReviewed, label: "Review sample products & prices", href: "/admin/products" },
    { done: Boolean(settings.whatsapp), label: "Add your WhatsApp number", href: "/admin/settings" },
    { done: Boolean(settings.shippingInfo), label: "Describe production & delivery times", href: "/admin/settings" },
    { done: Boolean(settings.legalName && settings.grievanceName), label: "Add your business name & grievance officer (required for online sellers in India)", href: "/admin/settings" },
    { done: policies.length === 3, label: "Publish Terms, Refund & Shipping policies", href: "/admin/pages" },
    { done: alertsConnected(alerts), label: "Get new-order alerts on your phone", href: "/admin/alerts" },
    { done: provider !== "none" && provider !== "demo", label: provider === "demo" ? "Turn off DEMO_MODE and add FAL_KEY" : "Add FAL_KEY to enable the AI studio", href: null },
    { done: imagesConfigured() && provider !== "demo", label: "Image generation (FAL_KEY)", href: null },
    { done: paymentProvider() !== null, label: "Optional: add Cashfree keys for online payment", href: null },
  ];
  const todo = checklist.filter((c) => !c.done);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold tracking-wider text-accent uppercase">Dashboard</p>
          <h1 className="text-3xl font-extrabold">Follow-up queue</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Everyone you can contact — orders and human requests first. Mark them followed up; if they come back, they return here automatically.
          </p>
        </div>
        <AdminLive keys={pending.map((l) => `${l.id}:${l.latestOrder?.id ?? ""}:${l.handoffAt?.getTime() ?? ""}:${l.activityAt.getTime()}`)} />
      </div>

      {todo.length > 0 && (
        <section className="rounded-3xl border border-sun/60 bg-sun-soft p-5">
          <h2 className="flex items-center gap-2 font-bold"><AlertTriangle className="size-4" /> Launch checklist</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {checklist.map((c) => (
              <li key={c.label} className="flex items-center gap-2 text-sm">
                <span className={cn("flex size-5 items-center justify-center rounded-full", c.done ? "bg-mint text-white" : "border border-gold")}>
                  {c.done && <Check className="size-3" />}
                </span>
                {c.href && !c.done ? <Link href={c.href} className="font-medium underline underline-offset-2">{c.label}</Link> : <span className={c.done ? "text-muted-foreground line-through" : "font-medium"}>{c.label}</span>}
              </li>
            ))}
          </ul>
          {!settings.catalogReviewed && (
            <form action={markCatalogReviewedAction} className="mt-4">
              <SubmitButton size="sm" variant="outline">I&apos;ve reviewed my products & prices</SubmitButton>
            </form>
          )}
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Summary">
        <Stat dark label="To follow up" value={String(pending.length)} />
        <Stat label="Open orders" value={String(openOrders)} tone="text-primary" />
        <Stat label="Need a human" value={String(pending.filter(needsHuman).length)} tone="text-accent" />
        <Stat label="Paid this month" value={formatInr(revenue)} tone="text-mint" sub={`${paidThisMonth.length} order${paidThisMonth.length === 1 ? "" : "s"}`} />
        {/* Speed matters more than wording (sales plan, section D). */}
        <Stat
          label="Lead → first message"
          value={firstReply.minutes === null ? "—" : formatMinutes(firstReply.minutes)}
          sub={firstReply.count ? `median of ${firstReply.count} lead${firstReply.count === 1 ? "" : "s"}, 30 days` : "after your first WhatsApp tap"}
          testId="first-reply"
        />
      </section>

      {revenueByPeriod && <RevenueChart series={revenueByPeriod} />}

      {(ads7d?.spend || adsMonth?.spend) ? (
        <section className="space-y-2" aria-label="Ads" data-testid="dashboard-roas">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold">Are the ads paying? (Google + Meta)</h2>
            <Link href="/admin/ads" className="text-sm font-semibold underline underline-offset-2">Details in Ads →</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {adsToday && <RoasTile label="Today" {...adsToday} testId="roas-today" />}
            {ads7d && <RoasTile label="Last 7 days" {...ads7d} testId="roas-7d" />}
            {adsMonth && <RoasTile label="This month" {...adsMonth} testId="roas-month" />}
          </div>
          <p className="text-xs text-muted-foreground">{ROAS_RULE} Revenue = paid orders from people who clicked an ad in the 90 days before.</p>
        </section>
      ) : null}

      <Suspense fallback={<div className="h-28 animate-pulse rounded-3xl border border-border bg-surface" aria-label="Loading fal.ai credits" />}>
        <FalCreditsLive />
      </Suspense>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Next to contact</h2>
        {pending.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-mint/40 bg-mint-soft px-6 py-12 text-center">
            <UserRoundCheck className="mx-auto size-8 text-mint" />
            <p className="mt-3 font-bold">All caught up!</p>
            <p className="text-sm text-muted-foreground">New and returning customers will appear here automatically.</p>
          </div>
        ) : (
          pending.slice(0, pendingRows).map((l) => <LeadCard key={l.id} lead={l} msg={msg} designUrls={designs.get(l.id) ?? []} />)
        )}
        <ShowMore param="next" next={pendingRows + FIRST} left={pending.length - pendingRows} step={FIRST} />
      </section>

      <TapDetails
        className="group rounded-3xl border border-border bg-surface"
        data-testid="quick-replies"
        summaryClassName="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden"
        summary={<><span>Ready answers for WhatsApp</span><ChevronDown className="size-4 transition group-open:rotate-180" /></>}
      >
        <div className="space-y-3 border-t border-border px-5 py-4">
          <p className="text-xs text-muted-foreground">
            Copy, then paste in the customer&apos;s chat. To use them with &quot;/&quot; in WhatsApp Business: Settings → Business tools → Quick replies.
          </p>
          {replies.map((r) => (
            <div key={r.label} className="rounded-2xl bg-muted px-4 py-3">
              <p className="text-sm font-bold">{r.label}</p>
              <p className="mt-1 text-sm whitespace-pre-line">{r.text}</p>
              <div className="mt-2">
                <CopyTextButton text={r.text} label="Copy" variant="outline" testId="quick-reply-copy" />
              </div>
            </div>
          ))}
        </div>
      </TapDetails>

      <ServerDetails
        param="followed"
        first={FIRST}
        loaded={doneRows > 0}
        className="group rounded-3xl border border-border bg-surface"
        summaryClassName="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden"
        summary={<><span>Followed up <span className="ml-1 font-normal text-muted-foreground">{done.length}</span></span><ChevronDown className="size-4 transition group-open:rotate-180" /></>}
      >
        <div className="divide-y divide-border border-t border-border">
          {done.length === 0 && <p className="px-5 py-4 text-sm text-muted-foreground">Checked-off customers collect here.</p>}
          {done.slice(0, doneRows).map((l) => {
            const urls = designs.get(l.id) ?? [];
            const state = fu(l);
            const step = nextFollowUpStep(state);
            const due = followUpDueAt(state);
            const chatLink = l.whatsapp ? leadMessageLink(l, msg, urls.length) : null;
            return (
              <div key={l.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid="followed-up-row">
                <div className="flex min-w-0 items-center gap-3">
                  <DesignThumbs urls={urls} size="sm" />
                  <div className="min-w-0">
                    <Link prefetch={false} href={`/s/${l.id}`} target="_blank" className="block truncate text-sm font-semibold hover:text-primary">{l.title}</Link>
                    <p className="text-xs text-muted-foreground">
                      {l.customerName ? `${l.customerName} · ` : ""}
                      {l.whatsapp ? formatPhone(l.whatsapp) : "no number"} · followed up {relativeTime(l.followedUpAt!)}
                    </p>
                    {l.whatsapp && (
                      <p className="text-xs text-muted-foreground" data-testid="follow-up-status">
                        {followUpStatus(l, step, due)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {chatLink && <FollowUpWhatsApp href={chatLink} sessionId={l.id} step={null} variant="ghost" />}
                  {urls.length > 0 && <CopyDesignButton urls={urls} name={`${l.customerName ?? "customer"}-design`} />}
                  {step && l.followUpCount > 0 && (
                    <form action={stopFollowUpsAction.bind(null, l.id, true)}>
                      <SubmitButton size="sm" variant="ghost">Stop reminders</SubmitButton>
                    </form>
                  )}
                  <form action={setFollowedUpAction.bind(null, l.id, false)}>
                    <SubmitButton size="sm" variant="ghost"><RotateCcw /> Move back</SubmitButton>
                  </form>
                </div>
              </div>
            );
          })}
          {done.length > doneRows && <div className="px-5 py-4"><ShowMore param="followed" next={doneRows + FIRST} left={done.length - doneRows} step={FIRST} /></div>}
        </div>
      </ServerDetails>
    </div>
  );
}

async function FalCreditsLive() {
  return <FalCredits fal={await getFalBalance()} />;
}

/** fal.ai credit balance (needs an ADMIN key; reading it is free). */
function FalCredits({ fal }: { fal: FalBalance | null }) {
  const low = fal?.ok && fal.balance < LOW_CREDITS_USD;
  return (
    <section
      className={cn("rounded-3xl border p-5", low ? "border-destructive/40 bg-destructive/5" : "border-border bg-surface")}
      aria-label="fal.ai credits"
      data-testid="fal-credits"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Sparkles className="size-4" /> fal.ai credits (AI previews)</p>
          {fal?.ok ? (
            <>
              <p className={cn("mt-1 text-3xl font-extrabold", low ? "text-destructive" : "text-mint")}>
                {fal.currency === "USD" ? "$" : `${fal.currency} `}
                {fal.balance.toFixed(2)}
              </p>
              <p className="text-xs text-muted-foreground">
                ≈ {Math.floor(fal.balance / 0.14)} preview pairs left · checked {relativeTime(fal.checkedAt)}
                {low && " · running low — top up so the studio keeps working"}
              </p>
            </>
          ) : fal ? (
            <p className="mt-1 text-sm font-semibold text-destructive">{fal.error}</p>
          ) : (
            <p className="mt-1 max-w-xl text-sm">
              See your balance here: on{" "}
              <a href="https://fal.ai/dashboard/keys" target="_blank" rel="noopener noreferrer" className="font-semibold underline">fal.ai → API Keys</a>, create a key with
              scope <b>ADMIN</b> and paste it below. Reading the balance costs nothing. You&apos;ll also get a Telegram alert when it drops below ${LOW_CREDITS_USD}.
            </p>
          )}
        </div>
        {fal && (
          <div className="flex flex-wrap items-center gap-2">
            <a href="https://fal.ai/dashboard" target="_blank" rel="noopener noreferrer" className={buttonClass(low ? "primary" : "outline", "sm")}>
              Top up on fal.ai <ArrowUpRight />
            </a>
            <ConfirmAction action={removeFalAdminKeyAction} confirm="Disconnect the fal.ai admin key from this dashboard?">
              Disconnect
            </ConfirmAction>
          </div>
        )}
      </div>
      {(!fal || !fal.ok) && (
        <div className="mt-3 max-w-xl">
          <FalAdminKeyForm />
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone, dark, sub, testId }: { label: string; value: string; tone?: string; dark?: boolean; sub?: string; testId?: string }) {
  return (
    <div className={cn("rounded-3xl p-5", dark ? "bg-foreground text-background" : "border border-border bg-surface")} data-testid={testId}>
      <p className={cn("text-sm", dark ? "text-background/70" : "text-muted-foreground")}>{label}</p>
      <p className={cn("mt-2 text-3xl font-extrabold", tone)}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Small pictures of the designs to send (at most two). */
function DesignThumbs({ urls, size }: { urls: string[]; size: "sm" | "md" }) {
  if (!urls.length) return null;
  return (
    <div className="flex shrink-0 gap-1.5">
      {urls.slice(0, 2).map((u) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={u}
          src={u.startsWith("/api/files/") ? `${u}?w=160` : u}
          alt="Their design"
          className={cn("rounded-xl border border-border bg-white object-contain", size === "sm" ? "size-12" : "size-16")}
          loading="lazy"
          data-testid="lead-design"
        />
      ))}
    </div>
  );
}

function formatMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60}m` : `${Math.round(h / 24)}d`;
}

/** The WhatsApp link with the right message of the sequence for this lead. */
function leadMessageLink(l: Lead, msg: MessageContext, designCount: number): string {
  const state = fu(l);
  const step = nextFollowUpStep(state) ?? Math.min(Math.max(l.followUpCount, 1), FOLLOW_UP_STEPS);
  return followUpLink(l.whatsapp, { ...msg, customerName: l.customerName, sessionId: l.id, order: l.latestOrder, paid: state.paid, step, designCount });
}

function followUpStatus(l: Lead, step: number | null, due: Date | null): string {
  const sent = `${l.followUpCount} of ${FOLLOW_UP_STEPS} messages sent`;
  if (l.followUpStoppedAt) return `${sent} · reminders stopped`;
  if (fu(l).paid) return `${sent} · paid`;
  if (!step) return `${sent} · sequence finished`;
  if (due) return `${sent} · message ${step} ${dueLabel(due)}`;
  return `${sent} · message ${step} next`;
}

function LeadCard({ lead, msg, designUrls }: { lead: Lead; msg: MessageContext; designUrls: string[] }) {
  const order = lead.latestOrder;
  const human = needsHuman(lead);
  const returning = Boolean(lead.followedUpAt && lead.activityAt > lead.followedUpAt);
  const state = fu(lead);
  const step = nextFollowUpStep(state);
  const due = followUpDueAt(state);
  const dueAgain = !returning && Boolean(lead.followedUpAt) && followUpDueNow(state);
  const chatLink = lead.whatsapp ? leadMessageLink(lead, msg, designUrls.length) : null;

  return (
    <article className="relative overflow-hidden rounded-3xl border border-border bg-surface shadow-[var(--shadow-soft)]">
      <span className={cn("absolute inset-y-0 left-0 w-1.5", order ? "bg-primary" : human ? "bg-accent" : "bg-mint")} />
      <div className="flex flex-col gap-4 p-5 pl-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {order && <Badge tone="primary"><ShoppingBag /> Order · {ORDER_STATUS_LABEL[order.status as keyof typeof ORDER_STATUS_LABEL] ?? order.status}</Badge>}
            {human && <Badge tone="accent"><Sparkles /> Needs a human</Badge>}
            {!order && !human && <Badge tone="mint"><CircleDot /> {returning ? "Active again" : dueAgain ? `Message ${step} due` : "New lead"}</Badge>}
            <SourceBadge attribution={lead.attribution} />
            {lead.attribution?.city && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground" data-testid="lead-city">
                <MapPin className="size-3" /> {lead.attribution.city}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="size-3" /> {relativeTime(lead.activityAt)}</span>
          </div>
          <DesignThumbs urls={designUrls} size="md" />
          <Link prefetch={false} href={`/s/${lead.id}`} target="_blank" className="group inline-flex max-w-full items-center gap-1 text-base font-bold hover:text-primary">
            <span className="truncate">{lead.title}</span>
            <ArrowUpRight className="size-4 shrink-0 opacity-50" />
          </Link>
          {human && lead.handoffReason ? (
            <p className="text-sm text-muted-foreground">“{lead.handoffReason}”</p>
          ) : (
            <p className="text-sm text-muted-foreground">{lead.messageCount} messages in this design</p>
          )}
          {order && (
            <p className="rounded-2xl bg-primary-soft px-3 py-2 text-sm">
              <span className="font-semibold">{order.productName}</span> · {order.sizeLabel} · {order.priceInr ? formatInr(order.priceInr) : "quote"} ·{" "}
              <Link prefetch={false} href="/admin/orders" className="font-semibold text-primary underline underline-offset-2">manage</Link>
              {lead.orderCount > 1 && <span className="text-muted-foreground"> · +{lead.orderCount - 1} earlier</span>}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {lead.customerName && <span className="font-semibold text-foreground">{lead.customerName} · </span>}
            {lead.whatsapp ? formatPhone(lead.whatsapp) : "No number"} · last active {formatIst(lead.activityAt)}
          </p>
          {lead.whatsapp && (
            <p className="text-xs font-semibold text-muted-foreground" data-testid="follow-up-status">
              {followUpStatus(lead, step, due)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {chatLink && <FollowUpWhatsApp href={chatLink} sessionId={lead.id} step={step} />}
          {designUrls.length > 0 && <CopyDesignButton urls={designUrls} name={`${lead.customerName ?? "customer"}-design`} />}
          <form action={setFollowedUpAction.bind(null, lead.id, true)}>
            <SubmitButton size="sm" variant="outline"><Check /> Followed up</SubmitButton>
          </form>
          {step && lead.followUpCount > 0 && (
            <form action={stopFollowUpsAction.bind(null, lead.id, true)}>
              <SubmitButton size="sm" variant="ghost">Stop reminders</SubmitButton>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}
