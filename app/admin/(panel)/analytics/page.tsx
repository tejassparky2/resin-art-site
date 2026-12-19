import Link from "next/link";
import { headers } from "next/headers";
import { ArrowDownRight, ArrowUpRight, Radio } from "lucide-react";
import { BarList, ColumnChart, Funnel } from "@/components/admin/charts";
import { CostsForm, ImportVisitsButton } from "@/components/admin/forms";
import { CopyTextButton } from "@/components/admin/copy-text";
import { staffDeviceToken } from "@/lib/admin-auth";
import { forgetWifiAction, markThisWifiAction } from "@/app/admin/actions";
import { listInternalNetworks, networkKey } from "@/lib/internal-networks";
import { ipFromHeaders } from "@/lib/ratelimit";
import { Badge } from "@/components/ui/primitives";
import {
  aiSpend,
  importedSpan,
  leadCounts,
  pendingImport,
  liveVisitors,
  productInterest,
  RANGES,
  recentSessions,
  resolveRange,
  salesReport,
  sessionBreakdown,
  sessionsOverTime,
  studioFunnel,
  topPages,
  trafficTotals,
  type RangeKey,
} from "@/lib/data/analytics";
import { getSettings, listProducts } from "@/lib/data/site";
import { adsMoney } from "@/lib/data/ads";
import { profitReport } from "@/lib/profit";
import { sourceLabel } from "@/lib/attribution";
import { cn, formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const dur = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);
const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
const country = (c: string) => {
  if (!c || c === "(unknown)" || c === "XX" || c === "T1") return c === "T1" ? "Tor network" : "Unknown";
  try {
    return COUNTRY.of(c) ?? c;
  } catch {
    return c;
  }
};
const STEP_LABEL: Record<string, string> = {
  view_item: "product",
  preview_created: "preview",
  add_to_cart: "cart",
  begin_checkout: "checkout",
  whatsapp_click: "WhatsApp",
  generate_lead: "corporate lead",
  purchase: "purchase",
};

function Delta({ now, before }: { now: number; before: number }) {
  if (!before && !now) return <span className="text-xs text-muted-foreground">—</span>;
  if (!before) return <span className="text-xs font-semibold text-mint">new</span>;
  const d = Math.round(((now - before) / before) * 100);
  const up = d >= 0;
  return (
    <span className={cn("inline-flex items-center text-xs font-semibold", up ? "text-mint" : "text-destructive")}>
      {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {Math.abs(d)}%
    </span>
  );
}

function Kpi({ label, value, now, before, hint }: { label: string; value: string; now: number; before: number; hint?: string }) {
  return (
    <div className="rounded-3xl border border-border bg-surface p-4 shadow-[var(--shadow-soft)]" data-testid="kpi">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <p className="text-2xl font-extrabold tabular-nums">{value}</p>
        <Delta now={now} before={before} />
      </div>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Card({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]", className)}>
      <h2 className="mb-3 font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default async function AdminAnalytics({ searchParams }: PageProps<"/admin/analytics">) {
  const sp0 = await searchParams;
  const range = resolveRange((sp0.range as string | undefined) ?? undefined);
  const { from, to, prevFrom, prevTo } = range;
  // "India only" hides foreign traffic (almost all of it is automated); default on.
  const cc = sp0.all === "1" ? null : "IN";
  const qs = (r: string, all = cc === null) => `/admin/analytics?range=${r}${all ? "&all=1" : ""}`;
  const [t, tp, sales, sessionsSeries, sources, devices, countries, cities, browsers, landings, referrers, campaigns, pages, interest, products, live, recent, leads, leadsPrev, pending, imported] =
    await Promise.all([
      trafficTotals(from, to, cc),
      trafficTotals(prevFrom, prevTo, cc),
      salesReport(range),
      sessionsOverTime(range, cc),
      sessionBreakdown("source", from, to, 12, cc),
      sessionBreakdown("device", from, to, 12, cc),
      sessionBreakdown("country", from, to, 12, cc),
      sessionBreakdown("city", from, to, 12, cc),
      sessionBreakdown("browser", from, to, 12, cc),
      sessionBreakdown("path", from, to, 12, cc),
      sessionBreakdown("referrer", from, to, 12, cc),
      sessionBreakdown("campaign", from, to, 12, cc),
      topPages(from, to, 15, cc),
      productInterest(from, to, cc),
      listProducts({ includeInactive: true }),
      liveVisitors(),
      recentSessions(from, to, 40, cc),
      leadCounts(from, to),
      leadCounts(prevFrom, prevTo),
      pendingImport(),
      importedSpan(),
    ]);
  const [ai, aiPrev, studio, siteSettings, adMoney] = await Promise.all([
    aiSpend(range),
    aiSpend({ ...range, from: prevFrom, to: prevTo }),
    studioFunnel(from, to, cc),
    getSettings(),
    adsMoney(range),
  ]);
  // Profit (owner, 20 Nov 2026): money kept minus printing, courier, Cashfree, ads, AI and tools.
  const periodDays = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86_400_000));
  const profit = profitReport({ orders: sales.paidList, adSpendInr: adMoney.spend, aiUsd: ai.total.paidUsd, days: periodDays, costs: siteSettings.costs });
  const usd = (v: number) => `$${v < 10 ? v.toFixed(2) : v.toFixed(0)}`;
  const s = sales.current;
  const sp = sales.previous;
  const conv = pct(s.paidOrders, t.sessions);
  const convPrev = pct(sp.paidOrders, tp.sessions);
  const label = (ts: number) => {
    const d = new Date(ts);
    return range.bucket === "hour"
      ? d.toLocaleTimeString("en-IN", { hour: "numeric", hour12: true, timeZone: "UTC" })
      : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  };
  const productName = new Map(products.map((p) => [p.id, p.name]));
  const productRows = products
    .map((p) => ({ id: p.id, name: p.name, views: interest.get(p.id)?.views ?? 0, carts: interest.get(p.id)?.carts ?? 0, sold: sales.byProduct.find((x) => x.id === p.id) }))
    .filter((p) => p.views || p.carts || p.sold)
    .sort((a, b) => (b.sold?.sales ?? 0) - (a.sold?.sales ?? 0) || b.views - a.views);
  const leadTotal = leads.studioWithWhatsapp + leads.corporate;
  const staffToken = staffDeviceToken();
  const h = await headers();
  const origin = process.env.SITE_URL?.replace(/\/+$/, "") || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  const staffLink = staffToken ? `${origin}/staff-device?k=${staffToken}` : null;
  const wifis = await listInternalNetworks().catch(() => []);
  const hereKey = networkKey(ipFromHeaders(h));
  const hereMarked = !!hereKey && wifis.some((w) => w.key === hereKey);
  const leadTotalPrev = leadsPrev.studioWithWhatsapp + leadsPrev.corporate;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold tracking-wider text-accent uppercase">Analytics</p>
          <h1 className="text-3xl font-extrabold">How the shop is doing</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Visits are counted by the site itself (bots and your own browsing are left out); sales come from paid orders. Compared with the previous {range.label.toLowerCase()} period. India time.
          </p>
        </div>
        <nav className="flex flex-wrap gap-1.5" aria-label="Date range">
          {(Object.keys(RANGES) as RangeKey[]).map((k) => (
            <Link
              key={k}
              href={qs(k)}
              className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold", k === range.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface hover:bg-muted")}
            >
              {RANGES[k]}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Visitors from:</span>
        <Link href={qs(range.key, false)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", cc ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface")} data-testid="india-only">
          India only
        </Link>
        <Link href={qs(range.key, true)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", !cc ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface")}>
          All countries
        </Link>
        <span className="text-xs text-muted-foreground">Sales and leads always include everything.</span>
      </div>

      {staffLink && (
        <details className="rounded-3xl border border-border bg-surface px-5 py-3 text-sm" data-testid="staff-device">
          <summary className="cursor-pointer font-semibold">Don&apos;t count your own phones</summary>
          <p className="mt-2 text-muted-foreground">
            This browser is already left out (you&apos;re signed in). Open this private link once in every other browser you use: Chrome or Safari on
            each phone, and WhatsApp&apos;s own browser (send it to yourself on WhatsApp and tap it). That browser&apos;s visits stop counting, and its
            earlier visits are removed from Analytics. Orders and sales are not touched. Don&apos;t share the link with customers.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyTextButton text={staffLink} label="Copy link" variant="outline" testId="staff-link-copy" />
            <a className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted" href={`https://wa.me/?text=${encodeURIComponent(staffLink)}`} target="_blank" rel="noreferrer">
              Send to my WhatsApp
            </a>
          </div>
        </details>
      )}

      <details className="rounded-3xl border border-border bg-surface px-5 py-3 text-sm" data-testid="wifi-exclude" open={!hereMarked && !wifis.length}>
        <summary className="cursor-pointer font-semibold">Don&apos;t count our WiFi {hereMarked ? "· this WiFi is not counted" : ""}</summary>
        <p className="mt-2 text-muted-foreground">
          Open this page on the shop or home WiFi (not mobile data) and tap the button. From then on, visits from every phone, PC and test
          browser on that WiFi are left out of Analytics. If the internet company changes your connection&apos;s address, visits start counting
          again: just tap the button once more. Orders and sales are never left out.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {hereMarked ? (
            <Badge>This WiFi is not counted</Badge>
          ) : (
            <form action={markThisWifiAction}>
              <button type="submit" className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground" data-testid="wifi-mark">
                Don&apos;t count this WiFi
              </button>
            </form>
          )}
          {wifis.map((w) => (
            <form key={w.key} action={forgetWifiAction.bind(null, w.key)} className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <span>{w.label}{w.key === hereKey ? " (this one)" : ""}</span>
              <button type="submit" className="underline">Count it again</button>
            </form>
          ))}
        </div>
      </details>

      {pending && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-sun/60 bg-sun-soft px-5 py-4" data-testid="import-banner">
          <div>
            <p className="font-semibold">Past visits from the server logs are ready to import</p>
            <p className="text-sm text-muted-foreground">Real-browser visits since 1 October (bots and your own admin visits removed). Fills in the earlier days on this page.</p>
          </div>
          <ImportVisitsButton hits={pending.hits} />
        </section>
      )}
      {imported && (
        <p className="text-xs text-muted-foreground" data-testid="imported-note">
          Includes visits imported from server logs ({imported.from.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} –{" "}
          {imported.to.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}). For those days, AI previews and WhatsApp taps weren&apos;t recorded, and cities aren&apos;t known.
        </p>
      )}

      <section className="flex flex-wrap items-center gap-3 rounded-3xl border border-mint/40 bg-mint-soft px-5 py-3" data-testid="live">
        <Radio className="size-5 text-[#0b7a5b]" />
        <p className="font-semibold">{live.length} {live.length === 1 ? "visitor" : "visitors"} on the site right now</p>
        <div className="flex flex-wrap gap-1.5">
          {live.slice(0, 8).map((v, i) => (
            <Badge key={i}>
              {v.path} · {sourceLabel(v.source)} · {v.device}
              {v.city ? ` · ${v.city}` : v.country ? ` · ${country(v.country)}` : ""}
            </Badge>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Total sales (paid)" value={formatInr(s.sales)} now={s.sales} before={sp.sales} hint={`${s.paidOrders} paid · ${s.placed} placed${s.refunds ? ` · ${formatInr(s.refunds)} refunded` : ""}`} />
        <Kpi label="Visits" value={String(t.sessions)} now={t.sessions} before={tp.sessions} hint={`sessions · one person can visit twice · ${t.pageViews} page views`} />
        <Kpi label="People" value={String(t.visitors)} now={t.visitors} before={tp.visitors} hint={`different visitors · ${t.newVisitors} new · ${t.visitors - t.newVisitors} came back`} />
        <Kpi label="Conversion rate" value={`${conv}%`} now={conv} before={convPrev} hint="paid orders ÷ sessions" />
        <Kpi label="Average order value" value={formatInr(s.aov)} now={s.aov} before={sp.aov} />
        <Kpi label="Leads" value={String(leadTotal)} now={leadTotal} before={leadTotalPrev} hint={`${leads.studioWithWhatsapp} studio WhatsApp · ${leads.corporate} corporate`} />
        <Kpi label="AI previews made" value={String(t.previews)} now={t.previews} before={tp.previews} hint={`${pct(t.previews, t.sessions)}% of sessions`} />
        <Kpi label="WhatsApp taps" value={String(t.whatsapp)} now={t.whatsapp} before={tp.whatsapp} hint="sessions that tapped a WhatsApp button" />
        <Kpi label="Returning customers" value={`${pct(s.returningCustomerOrders, s.paidOrders)}%`} now={s.returningCustomerOrders} before={0} hint={`${s.returningCustomerOrders} of ${s.paidOrders} paid orders`} />
        <Kpi label="New visitors" value={String(t.newVisitors)} now={t.newVisitors} before={tp.newVisitors} hint={`${t.visitors - t.newVisitors} came back`} />
        <Kpi label="Bounce rate" value={`${pct(t.bounced, t.sessions)}%`} now={pct(t.bounced, t.sessions)} before={pct(tp.bounced, tp.sessions)} hint="left after one page" />
        <Kpi label="Avg. session" value={dur(t.avgSeconds)} now={t.avgSeconds} before={tp.avgSeconds} />
        <Kpi label="Discounts given" value={formatInr(s.discounts)} now={s.discounts} before={sp.discounts} hint="referral codes" />
        <Kpi
          label="AI spend"
          value={usd(ai.total.paidUsd)}
          now={ai.total.paidUsd}
          before={aiPrev.total.paidUsd}
          hint={`fal only · ${ai.total.previews} previews · ${ai.total.edits} edits · ${usd(Math.max(0, ai.total.totalUsd - ai.total.paidUsd))} on plan credits`}
        />
        <Kpi
          label="AI spend per paid order"
          value={s.paidOrders ? usd(ai.total.paidUsd / s.paidOrders) : "—"}
          now={s.paidOrders ? ai.total.paidUsd / s.paidOrders : 0}
          before={sp.paidOrders ? aiPrev.total.paidUsd / sp.paidOrders : 0}
          hint={`${ai.total.chats} AI chats in this period`}
        />
      </div>

      <Card title={`Profit · ${range.label.toLowerCase()}`}>
        <div data-testid="profit">
          <table className="w-full text-sm">
            <tbody>
              <tr className="border-b border-border">
                <td className="py-2 font-semibold">Sales kept</td>
                <td className="py-2 text-xs text-muted-foreground">after refunds</td>
                <td className="py-2 text-right font-semibold tabular-nums" data-testid="profit-sales">{formatInr(profit.sales)}</td>
              </tr>
              {profit.costs.map((c) => (
                <tr key={c.key} className="border-b border-border" data-testid={`profit-${c.key}`}>
                  <td className="py-2">{c.label}</td>
                  <td className="py-2 text-xs text-muted-foreground">{c.note}</td>
                  <td className="py-2 text-right tabular-nums">−{formatInr(c.inr)}</td>
                </tr>
              ))}
              <tr>
                <td className="pt-3 text-base font-extrabold">Profit</td>
                <td className="pt-3 text-xs text-muted-foreground">{profit.marginPct === null ? "no sales yet" : `${profit.marginPct}% of sales`}</td>
                <td className={cn("pt-3 text-right text-base font-extrabold tabular-nums", profit.profit < 0 ? "text-destructive" : "text-mint")} data-testid="profit-total">
                  {profit.profit < 0 ? `−${formatInr(-profit.profit)}` : formatInr(profit.profit)}
                </td>
              </tr>
              <tr>
                <td className="pt-2 font-semibold">Profit after printing only</td>
                <td className="pt-2 text-xs text-muted-foreground">
                  sales − printing (filament){profit.afterPrintingPct === null ? "" : ` · ${profit.afterPrintingPct}% of sales`}
                </td>
                <td className={cn("pt-2 text-right font-bold tabular-nums", profit.afterPrinting < 0 ? "text-destructive" : "text-mint")} data-testid="profit-after-printing">
                  {profit.afterPrinting < 0 ? `−${formatInr(-profit.afterPrinting)}` : formatInr(profit.afterPrinting)}
                </td>
              </tr>
            </tbody>
          </table>
          <details className="mt-4 rounded-2xl border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">Edit costs</summary>
            <div className="mt-3">
              <CostsForm costs={siteSettings.costs} />
            </div>
          </details>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Sales over time">
          <ColumnChart points={sales.overTime} label={label} bucket={range.bucket} format={formatInr} tone="accent" />
        </Card>
        <Card title="Sessions over time">
          <ColumnChart points={sessionsSeries} label={label} bucket={range.bucket} />
        </Card>
      </div>

      <Card title="AI spend per day (US$, fal only)">
        <div data-testid="ai-spend">
          <ColumnChart points={ai.days.map((d) => ({ t: d.t, v: Math.round(d.paidUsd * 100) / 100 }))} label={label} bucket={range.bucket} format={usd} tone="accent" />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-muted-foreground uppercase">
                <tr>
                  <th className="py-2">{range.bucket === "hour" ? "Hour" : "Day"}</th>
                  <th className="py-2 text-right">AI chats</th>
                  <th className="py-2 text-right">Previews</th>
                  <th className="py-2 text-right">Edits</th>
                  <th className="py-2 text-right">Chat</th>
                  <th className="py-2 text-right">Images</th>
                  <th className="py-2 text-right">All use</th>
                  <th className="py-2 text-right">fal (paid)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ai.days.filter((d) => d.totalUsd > 0 || d.chats > 0).reverse().map((d) => (
                  <tr key={d.t}>
                    <td className="py-1.5 font-semibold">{label(d.t)}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.chats}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.previews}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.edits}</td>
                    <td className="py-1.5 text-right tabular-nums">{usd(d.chatUsd)}</td>
                    <td className="py-1.5 text-right tabular-nums">{usd(d.imageUsd)}</td>
                    <td className="py-1.5 text-right tabular-nums">{usd(d.totalUsd)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{usd(d.paidUsd)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-border font-bold">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right tabular-nums">{ai.total.chats}</td>
                  <td className="py-2 text-right tabular-nums">{ai.total.previews}</td>
                  <td className="py-2 text-right tabular-nums">{ai.total.edits}</td>
                  <td className="py-2 text-right tabular-nums">{usd(ai.total.chatUsd)}</td>
                  <td className="py-2 text-right tabular-nums">{usd(ai.total.imageUsd)}</td>
                  <td className="py-2 text-right tabular-nums">{usd(ai.total.totalUsd)}</td>
                  <td className="py-2 text-right tabular-nums">{usd(ai.total.paidUsd)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            fal (paid) is the only AI money spent: it is what Profit counts and what the chart shows. Claude chat and OpenAI images run on the API
            credits that come with the Claude and ChatGPT subscriptions, already counted in Tool subscriptions. Chat and Images show how much AI was
            used either way (chat from token use; previews ~$0.14 a pair and edits ~$0.04 each, at fal prices). Your exact fal bill is on fal.ai.
          </p>
        </div>
      </Card>

      <Card title="Design studio, step by step">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="studio-funnel">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1.5 font-semibold">Step</th>
                <th className="py-1.5 text-right font-semibold">Visits</th>
                <th className="py-1.5 text-right font-semibold">People</th>
                <th className="py-1.5 text-right font-semibold">From Google Ads (visits)</th>
              </tr>
            </thead>
            <tbody>
              {studio.map((st) => {
                const base = studio[0];
                return (
                  <tr key={st.key} className="border-t border-border">
                    <td className="py-2">{st.label}</td>
                    <td className="py-2 text-right tabular-nums">
                      {st.all}{" "}
                      {st.key !== "opened" && base.all > 0 && <span className="ml-1 text-xs text-muted-foreground">{pct(st.all, base.all)}%</span>}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {st.people}{" "}
                      {st.key !== "opened" && base.people > 0 && <span className="ml-1 text-xs text-muted-foreground">{pct(st.people, base.people)}%</span>}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {st.ads}{" "}
                      {st.key !== "opened" && base.ads > 0 && <span className="ml-1 text-xs text-muted-foreground">{pct(st.ads, base.ads)}%</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Visits count each time someone came (one person can come twice); People counts each person once. Percentages are of the
          first row in the same column. Steps before &quot;Gave their number&quot; are recorded from 11 Nov 2026. Compare weeks before
          and after a change to the studio&apos;s first screen; at about 12 ad visits a day, read it over at least 150 visits.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Conversion funnel (sessions)">
          <Funnel
            steps={[
              { label: "Visited the site", value: t.sessions },
              { label: "Viewed a product", value: t.viewedProduct },
              { label: "Made an AI preview", value: t.previews },
              { label: "Added to cart", value: t.addedToCart },
              { label: "Reached checkout (order placed)", value: t.reachedCheckout },
              { label: "Paid", value: s.paidOrders },
            ]}
          />
          <p className="mt-3 text-xs text-muted-foreground">A visitor can skip steps (e.g. order from the studio without the cart), so steps are counted independently.</p>
        </Card>
        <Card title="Sessions by traffic source">
          <BarList
            rows={sources.map((r) => ({
              label: sourceLabel(r.key),
              value: r.sessions,
              sub: `${r.previews} previews · ${r.whatsapp} WhatsApp · ${r.checkouts} checkouts`,
            }))}
          />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Sales by first source">
          <BarList rows={sales.bySource.map((r) => ({ label: sourceLabel(r.source), value: r.sales, sub: `${r.orders} paid order${r.orders === 1 ? "" : "s"}` }))} format={formatInr} empty="No paid orders in this period" />
        </Card>
        <Card title="Referring sites">
          <BarList rows={referrers.filter((r) => r.key !== "(unknown)").map((r) => ({ label: r.key, value: r.sessions }))} empty="No referring sites (direct, app or AI visits)" />
        </Card>
        <Card title="Campaigns (utm_campaign)">
          <BarList rows={campaigns.filter((r) => r.key !== "(unknown)").map((r) => ({ label: r.key, value: r.sessions }))} empty="No tagged campaigns yet" />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Top landing pages">
          <BarList rows={landings.map((r) => ({ label: r.key, value: r.sessions, sub: `${r.previews} previews · ${r.checkouts} checkouts` }))} />
        </Card>
        <Card title="Most viewed pages">
          <BarList rows={pages.map((r) => ({ label: r.path, value: r.views, sub: `${r.sessions} sessions` }))} />
        </Card>
      </div>

      <Card title="Products">
        {productRows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs text-muted-foreground uppercase">
                <tr>
                  <th className="py-2">Product</th>
                  <th className="py-2 text-right">Viewed (sessions)</th>
                  <th className="py-2 text-right">Added to cart</th>
                  <th className="py-2 text-right">Units sold</th>
                  <th className="py-2 text-right">Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {productRows.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 font-semibold">{p.name}</td>
                    <td className="py-2 text-right tabular-nums">{p.views}</td>
                    <td className="py-2 text-right tabular-nums">{p.carts}</td>
                    <td className="py-2 text-right tabular-nums">{p.sold?.qty ?? 0}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatInr(p.sold?.sales ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No product views or sales in this period.</p>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card title="Devices">
          <BarList rows={devices.map((r) => ({ label: r.key, value: r.sessions }))} />
        </Card>
        <Card title="Browsers / apps">
          <BarList rows={browsers.map((r) => ({ label: r.key, value: r.sessions }))} />
        </Card>
        <Card title="Countries">
          <BarList rows={countries.map((r) => ({ label: country(r.key), value: r.sessions }))} />
        </Card>
        <Card title="Cities">
          <BarList
            rows={cities.filter((r) => r.key !== "(unknown)").map((r) => ({ label: r.key, value: r.sessions }))}
            empty="Turn on Cloudflare → Rules → Managed Transforms → “Add visitor location headers” to see cities."
          />
        </Card>
      </div>

      <Card title={`Recent sessions (${recent.length})`}>
        {recent.length ? (
          <ul className="divide-y divide-border" data-testid="recent-sessions">
            {recent.map((r, i) => (
              <li key={i} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold tabular-nums">
                    {r.start.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" })}
                  </span>
                  <Badge>{sourceLabel(r.source)}{r.campaign ? ` · ${r.campaign}` : ""}</Badge>
                  <span className="text-muted-foreground">
                    {r.device}
                    {r.browser ? ` · ${r.browser}` : ""} · {r.city ? `${r.city}, ` : ""}
                    {r.country ? country(r.country) : "Unknown"}
                    {r.returning ? " · returning" : " · new"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.pages} page{r.pages === 1 ? "" : "s"} · {dur(r.seconds)} · {r.paths.join(" → ")}
                  {r.steps.filter((x) => STEP_LABEL[x]).length > 0 && (
                    <span className="font-semibold text-foreground"> · {r.steps.filter((x) => STEP_LABEL[x]).map((x) => STEP_LABEL[x]).join(", ")}</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No visits recorded in this period yet. Tracking starts from the day this page was added.</p>
        )}
      </Card>
      <p className="text-xs text-muted-foreground">
        Product names: {productName.size} in the catalog. Sales use the order total after discounts; &ldquo;first source&rdquo; is where the buyer first came from (ChatGPT, Google…).
      </p>
    </div>
  );
}
