import Link from "next/link";
import { Download, Trash2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { deleteAdSpendAction } from "@/app/admin/actions";
import { Funnel } from "@/components/admin/charts";
import { CopyTextButton } from "@/components/admin/copy-text";
import { RoasTile, ROAS_RULE } from "@/components/admin/roas";
import { AdSpendForm, AdsLeadTagForm, GaSecretForm, RefreshMetaSpendButton } from "@/components/admin/forms";
import { googleLearningStatus } from "@/lib/google-analytics";
import { STUDIO_LEAD_VALUE_INR } from "@/lib/google-ads-tag";
import { adSpendSyncKey } from "@/lib/admin-auth";
import { getSpendSyncStatus, istStamp, syncMetaSpendIfStale } from "@/lib/ad-spend-sync";
import { googleAdsScript } from "@/lib/google-ads-script";
import { getMetaConfig } from "@/lib/meta";
import { siteBase } from "@/lib/structured-data";
import { Badge } from "@/components/ui/primitives";
import { AD_CHANNELS, adsReport, googleClickLeads, type AdBreakdownRow, type AdChannelFilter, type AdSession } from "@/lib/data/ads";
import { GOOGLE_LEAD_TAG_LIVE, UPLOAD_CONVERSION_NAME, UPLOAD_LEAD_VALUE_INR, uploadRows } from "@/lib/google-ads-upload";
import { RANGES, resolveRange, type RangeKey } from "@/lib/data/analytics";
import { ORDER_STATUS_LABEL } from "@/lib/order-status";
import { cn, formatInr, formatIst, formatPhone, orderNo } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CHANNEL_LABEL: Record<AdChannelFilter, string> = { all: "All ads", Google: "Google Ads", Meta: "Meta ads" };

/** "45 s", "3 min 20 s"; "—" when only one event was recorded (no end known). */
const duration = (s: number | null) => (s === null ? "—" : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`);

function didWhat(v: AdSession): string {
  const did = [v.preview && "made a preview", v.whatsapp && "tapped WhatsApp", v.checkout ? "reached checkout" : v.addedToCart && "added to cart", v.corporateLead && "corporate enquiry", !v.preview && !v.checkout && !v.addedToCart && v.viewedProduct && "viewed a product"].filter(Boolean);
  return did.length ? did.join(", ") : v.bounced ? "left at once" : "looked around";
}

function Kpi({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId?: string }) {
  return (
    <div className="rounded-3xl border border-border bg-surface p-4 shadow-[var(--shadow-soft)]" data-testid={testId ?? "ads-kpi"}>
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Card({ title, children, className, testId }: { title: string; children: React.ReactNode; className?: string; testId?: string }) {
  return (
    <section className={cn("rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]", className)} data-testid={testId}>
      <h2 className="mb-3 font-bold">{title}</h2>
      {children}
    </section>
  );
}

function BreakdownTable({ rows, keyLabel, testId, empty }: { rows: AdBreakdownRow[]; keyLabel: string; testId: string; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm" data-testid={testId}>
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="pb-2 font-medium">{keyLabel}</th>
            <th className="pb-2 text-right font-medium">Visits</th>
            <th className="pb-2 text-right font-medium">Previews</th>
            <th className="pb-2 text-right font-medium">WhatsApp</th>
            <th className="pb-2 text-right font-medium">Leads</th>
            <th className="pb-2 text-right font-medium">Checkouts</th>
            <th className="pb-2 text-right font-medium">Orders</th>
            <th className="pb-2 text-right font-medium">Revenue</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-border/60">
              <td className="max-w-[16rem] truncate py-2 pr-3 font-medium">{r.key}</td>
              <td className="py-2 text-right">{r.visits}</td>
              <td className="py-2 text-right">{r.previews}</td>
              <td className="py-2 text-right">{r.whatsapp}</td>
              <td className="py-2 text-right">{r.leads}</td>
              <td className="py-2 text-right">{r.checkouts}</td>
              <td className="py-2 text-right font-semibold">{r.orders}</td>
              <td className="py-2 text-right font-semibold">{r.revenue ? formatInr(r.revenue) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function AdminAds({ searchParams }: PageProps<"/admin/ads">) {
  const sp = await searchParams;
  const range = resolveRange((sp.range as string | undefined) ?? "30d");
  const channel = (AD_CHANNELS as string[]).includes(String(sp.ch)) ? (sp.ch as AdChannelFilter) : "all";
  const qs = (r: string, c: AdChannelFilter = channel) => `/admin/ads?range=${r}${c === "all" ? "" : `&ch=${c}`}`;
  // Meta's spend is read from its API when it is 15+ minutes old (lib/ad-spend-sync.ts).
  await syncMetaSpendIfStale().catch(() => {});
  const [r, sync, meta, google, clickLeads] = await Promise.all([
    adsReport(range, channel),
    getSpendSyncStatus(),
    getMetaConfig(),
    googleLearningStatus(),
    googleClickLeads().catch(() => []),
  ]);
  const uploadable = uploadRows(clickLeads);
  const syncKey = adSpendSyncKey();
  const t = r.totals;
  const per = (spend: number, count: number) => (spend && count ? formatInr(Math.round(spend / count)) : "—");
  const roas = t.spend ? Math.round((t.revenue / t.spend) * 10) / 10 : 0;
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold tracking-wider text-accent uppercase">Ads</p>
          <h1 className="text-3xl font-extrabold">What the ads bring in</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Visits and actions from people who arrived by clicking an ad. Leads and orders count when the customer clicked an ad in the 90 days before, even if they first found us somewhere else. India time.
          </p>
        </div>
        <nav className="flex flex-wrap gap-1.5" aria-label="Date range">
          {(Object.keys(RANGES) as RangeKey[]).map((k) => (
            <Link key={k} href={qs(k)} className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold", k === range.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface hover:bg-muted")}>
              {RANGES[k]}
            </Link>
          ))}
        </nav>
      </div>

      <nav className="flex flex-wrap gap-1.5" aria-label="Channel">
        {AD_CHANNELS.map((c) => (
          <Link key={c} href={qs(range.key, c)} className={cn("rounded-full border px-3.5 py-1.5 text-sm font-semibold", c === channel ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface hover:bg-muted")}>
            {CHANNEL_LABEL[c]}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
        <Kpi testId="ads-visits" label="Ad visits" value={String(t.visits)} hint={`${t.visits - t.bounced} looked around · ${t.bounced} left at once`} />
        <Kpi label="Free previews made" value={String(t.previews)} hint={t.visits ? `${Math.round((t.previews / t.visits) * 100)}% of ad visits` : undefined} />
        <Kpi testId="ads-leads" label="Leads" value={String(t.leads)} hint={`${t.studioLeads} studio chats with WhatsApp · ${t.corporateLeads} corporate · ${t.whatsapp} WhatsApp taps`} />
        <Kpi testId="ads-orders" label="Paid orders" value={String(t.paidOrders)} hint={`${t.studioOrders} studio · ${t.shopOrders} shop · ${t.placed} placed`} />
        <Kpi testId="ads-revenue" label="Revenue from ads" value={formatInr(t.revenue)} hint="paid orders" />
        <Kpi testId="ads-spend" label="Ad spend" value={t.spend ? formatInr(t.spend) : "—"} hint={t.spend ? `ROAS ${Math.round(roas * 100)}% (revenue ÷ spend)` : "filled in automatically, or add it below"} />
        <Kpi label="Cost per lead" value={per(t.spend, t.leads)} />
        <Kpi testId="ads-cpo" label="Cost per paid order" value={per(t.spend, t.paidOrders)} />
        <Kpi
          testId="ads-time"
          label="Time on site (average)"
          value={t.timedVisits ? duration(t.avgSeconds) : "—"}
          hint={t.timedVisits ? `median ${duration(t.medianSeconds)} · ${t.stayedMinute} of ${t.timedVisits} stayed 1 min+` : "shows once visitors leave the page"}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_2fr]" data-testid="ads-roas">
        <RoasTile label={`${range.label} · ${CHANNEL_LABEL[channel]}`} spend={t.spend} revenue={t.revenue} paidOrders={t.paidOrders} testId="ads-roas-tile" />
        <p className="self-center text-sm text-muted-foreground">
          {ROAS_RULE} Your rule: keep 60–70% of every sale for the printer, electricity, packaging and profit. Judge on a week or more:
          one sale more or less swings a single day.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="From click to order">
          <Funnel
            steps={[
              { label: "Ad visits", value: t.visits },
              { label: "Viewed a product", value: t.viewedProduct },
              { label: "Made a free preview", value: t.previews },
              { label: "Started checkout", value: t.checkouts },
              { label: "Paid orders", value: t.paidOrders },
            ]}
          />
          <p className="mt-3 text-xs text-muted-foreground">Paid orders include studio orders paid later on WhatsApp or the order page.</p>
        </Card>

        <Card title="By day" testId="ads-by-day">
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Day</th>
                  <th className="pb-2 text-right font-medium">Visits</th>
                  <th className="pb-2 text-right font-medium">Previews</th>
                  <th className="pb-2 text-right font-medium">Leads</th>
                  <th className="pb-2 text-right font-medium">Orders</th>
                  <th className="pb-2 text-right font-medium">Revenue</th>
                  <th className="pb-2 text-right font-medium">Spend</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {r.byDay.map((d) => (
                  <tr key={d.day} className="border-t border-border/60">
                    <td className="py-1.5 pr-3">{day(d.day)}</td>
                    <td className="py-1.5 text-right">{d.visits || "—"}</td>
                    <td className="py-1.5 text-right">{d.previews || "—"}</td>
                    <td className="py-1.5 text-right">{d.leads || "—"}</td>
                    <td className="py-1.5 text-right font-semibold">{d.orders || "—"}</td>
                    <td className="py-1.5 text-right">{d.revenue ? formatInr(d.revenue) : "—"}</td>
                    <td className="py-1.5 text-right">{d.spend ? formatInr(d.spend) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="By keyword (Google) / ad name (Meta)" testId="ads-by-keyword">
        <BreakdownTable rows={r.byKeyword} keyLabel="Keyword" testId="ads-keyword-table" empty="No ad visits in this period yet." />
        {r.byKeyword.some((k) => k.key === "(keyword not tracked)") && (
          <p className="mt-3 rounded-2xl bg-sun-soft px-3 py-2 text-xs">
            To see the keyword for every click, add this in Google Ads → Campaign → Settings → <b>Campaign URL options</b> → <b>Final URL suffix</b>:{" "}
            <code className="font-mono">utm_source=google&amp;utm_medium=cpc&amp;utm_campaign=search&amp;utm_term={"{keyword}"}</code>
          </p>
        )}
      </Card>

      <Card title={`Each ad visitor (latest ${r.recentVisits.length})`} testId="ads-visitors">
        {r.recentVisits.length === 0 ? (
          <p className="text-sm text-muted-foreground">No ad visits in this period yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm" data-testid="ads-visitors-table">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">When</th>
                  <th className="pb-2 font-medium">Platform</th>
                  <th className="pb-2 font-medium">City</th>
                  <th className="pb-2 font-medium">Keyword / ad</th>
                  <th className="pb-2 font-medium">Landed on</th>
                  <th className="pb-2 text-right font-medium">Pages</th>
                  <th className="pb-2 text-right font-medium">Time on site</th>
                  <th className="pb-2 font-medium">What they did</th>
                </tr>
              </thead>
              <tbody>
                {r.recentVisits.map((v, i) => (
                  <tr key={`${v.startedAt.toISOString()}-${i}`} className="border-t border-border" data-testid="ads-visitor">
                    <td className="py-2 whitespace-nowrap">{formatIst(v.startedAt)}</td>
                    <td className="py-2">{v.source}</td>
                    <td className="py-2">{v.city ?? "—"}</td>
                    <td className="py-2">{v.term ?? "—"}</td>
                    <td className="py-2 font-mono text-xs">{v.landing}</td>
                    <td className="py-2 text-right tabular-nums">{v.pages}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{duration(v.seconds)}</td>
                    <td className="py-2">{didWhat(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Time on site runs from arriving to leaving the last page. “—” means the visit ended before we could tell (older visits, or the phone closed the browser at once).</p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="By landing page">
          <BreakdownTable rows={r.byLanding} keyLabel="Page" testId="ads-landing-table" empty="No ad visits yet." />
        </Card>
        <Card title="By platform">
          <BreakdownTable rows={r.bySource} keyLabel="Source" testId="ads-source-table" empty="No ad visits yet." />
        </Card>
      </div>

      <Card title="By city" testId="ads-by-city">
        <BreakdownTable rows={r.byCity} keyLabel="City" testId="ads-city-table" empty="No ad visits yet." />
        <p className="mt-3 text-xs text-muted-foreground">
          Visits and leads: the city of their internet connection (from Cloudflare). Orders: the delivery city.
        </p>
      </Card>

      <Card title={`Orders from ads (${r.orders.length})`} testId="ads-orders-list">
        {r.orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders from ads in this period yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {r.orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <Link href={`/order/${o.id}`} target="_blank" className="font-mono font-semibold hover:text-primary">{orderNo(o.orderNumber)}</Link>{" "}
                  · {o.productName} · <span className="text-muted-foreground">{o.customerName ?? "—"}</span>
                  <span className="block text-xs text-muted-foreground">
                    {o.kind === "studio" ? "Studio" : o.kind === "custom" ? "Payment link" : "Shop"} · {o.ad.source}
                    {o.ad.term ? ` · “${o.ad.term}”` : ""} · clicked {formatIst(new Date(o.ad.at))} · placed {formatIst(o.createdAt)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={o.paidAt ? "mint" : o.status === "cancelled" ? "danger" : "sun"}>{ORDER_STATUS_LABEL[o.status as keyof typeof ORDER_STATUS_LABEL] ?? o.status}</Badge>
                  <span className="font-semibold tabular-nums">{formatInr(o.value)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={`Studio leads from ads (${r.leads.length})`} testId="ads-leads-list">
        {r.leads.length === 0 ? (
          <p className="text-sm text-muted-foreground">No studio chats with a WhatsApp number from ads in this period yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {r.leads.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <Link href={`/s/${l.id}`} target="_blank" className="font-semibold hover:text-primary">{l.title || "Design chat"}</Link>{" "}
                  · {l.customerName ?? "—"} · {formatPhone(l.whatsapp)}
                  <span className="block text-xs text-muted-foreground">
                    {l.ad.source}
                    {l.ad.term ? ` · “${l.ad.term}”` : ""} · {formatIst(l.createdAt)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Teach Google who buys" testId="google-learning">
        <p className="mb-3 text-sm text-muted-foreground">
          So Google Ads can bid for buyers instead of clicks. When a customer gives their WhatsApp number in the studio, the lead goes
          straight to Google Ads (₹{STUDIO_LEAD_VALUE_INR}, with the number hashed so Google can match it to the ad click) and to Google Analytics as{" "}
          <b>studio_lead</b>. Sales come in through Google Analytics: a sale paid in another browser than the ad click (the website link
          opened inside WhatsApp) is sent to Google from the server, as the visitor who clicked the ad.
        </p>
        <ul className="mb-4 space-y-1 text-sm" data-testid="google-learning-status">
          <li>{google.measurementId ? `✓ Google Analytics ${google.measurementId}` : "✗ No Google Analytics ID (Settings → Settings & FAQ)"}</li>
          <li>{google.adsLeadSendTo ? `✓ Leads go straight to Google Ads (${google.adsLeadSendTo})` : "✗ Leads don't go to Google Ads directly yet: add the conversion below"}</li>
          <li>{google.hasSecret ? "✓ Server sales reporting on" : "✗ Server sales reporting off: add the secret below"}</li>
          {google.last && (
            <li className={google.last.ok ? "text-muted-foreground" : "text-destructive"}>
              Last sale sent {istStamp(new Date(google.last.at))}
              {google.last.orderNumber ? ` (order #${String(google.last.orderNumber).padStart(5, "0")})` : ""}: {google.last.ok ? "accepted" : google.last.error}
            </li>
          )}
        </ul>
        <div className="space-y-3">
          <AdsLeadTagForm sendTo={google.adsLeadSendTo} />
          <GaSecretForm hasSecret={google.hasSecret} />
        </div>
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
          <li>
            Google Analytics → <b>Admin</b> → <b>Data streams</b> → your website stream → <b>Measurement Protocol API secrets</b> → <b>Create</b> →
            nickname &ldquo;Yours3D server&rdquo; → copy the <b>Secret value</b> into the box above.
          </li>
          <li>
            Google Analytics → <b>Admin</b> → <b>Events</b> (after the first lead) or <b>Key events</b> → <b>New key event</b> → <code>studio_lead</code>.
          </li>
          <li>
            Google Ads → <b>Goals</b> → <b>Conversions</b> → create a <b>Submit lead form</b> conversion that uses the <b>Google tag</b> (website
            code, not Google Analytics): value ₹{STUDIO_LEAD_VALUE_INR}, count <b>One</b>, <b>Primary</b>, enhanced conversions on (Google tag / code). Copy its{" "}
            <code>send_to</code> value (AW-…/…) into the first box above.
          </li>
          <li>
            Don&apos;t also import <code>studio_lead</code> from Google Analytics as Primary, or each lead counts twice (Secondary is fine).
          </li>
        </ol>
      </Card>

      <Card title="Send older leads to Google Ads" testId="google-upload">
        <p className="mb-3 text-sm text-muted-foreground">
          The website has told Google Ads about every studio lead since {formatIst(GOOGLE_LEAD_TAG_LIVE)}. Leads from before that came from
          Google ads too, and Google learns faster with them: this file has each one&apos;s Google click ID and time (no names or numbers),
          ready to upload. Only leads from before that time are in it, so nothing counts twice.
        </p>
        <p className="mb-3 text-sm font-semibold" data-testid="google-upload-count">
          {uploadable.length === 0 ? "No older Google-ad leads to upload." : `${uploadable.length} older lead${uploadable.length === 1 ? "" : "s"} from Google ads ready to upload.`}
        </p>
        {uploadable.length > 0 && (
          <a href="/api/admin/google-ads-upload" download className={buttonClass("primary", "sm")} data-testid="google-upload-download">
            <Download /> Download the Google Ads upload file
          </a>
        )}
        <p className="mt-3 text-xs font-semibold text-mint" data-testid="google-upload-done">
          ✓ Done on 10 Nov 2026: the 5 leads from 5–7 Nov were uploaded to &ldquo;{UPLOAD_CONVERSION_NAME}&rdquo; (₹{UPLOAD_LEAD_VALUE_INR} each).
          Uploading the same leads again changes nothing.
        </p>
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-semibold">How it was set up (for next time)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
            <li>
              Google Ads → <b>Goals</b> → <b>Conversions</b> → <b>Create conversion action</b> → data source <b>Conversions offline</b> (connect
              later) → category <b>Submit lead form</b> → <b>Create conversion</b> (not the form_submit suggestion): name{" "}
              <b>{UPLOAD_CONVERSION_NAME}</b>, value ₹{UPLOAD_LEAD_VALUE_INR} same value, count <b>One</b>, 90 days, <b>Primary</b>.
            </li>
            <li>Wait about 6 hours (Google won&apos;t take an upload for a brand-new conversion straight away).</li>
            <li>
              Open the conversion → <b>Connect data source</b> → <b>File upload</b> (an existing connection, or Tools → <b>Data manager</b> →
              Connect product → File upload → Conversions → offline) → upload the file above.
            </li>
            <li>
              Google matches the columns itself (time → conversion date/time, click ID → GCLID, value, currency); leave the optional fields
              empty → Review → <b>Finish</b>. Keep the Google Ads tab in front while you do it: in a background tab its buttons don&apos;t respond.
            </li>
          </ol>
        </details>
      </Card>

      <Card title="Ad spend" testId="ads-spend-card">
        <p className="mb-3 text-sm text-muted-foreground">
          Filled in automatically, one row per day marked &ldquo;auto&rdquo;: Google Ads sends its cost every hour (a script in your Google
          Ads account), and Meta&apos;s is read from Meta&apos;s API. A synced day replaces anything typed for that day, so nothing counts
          twice. Amounts are before GST. You can still add a row by hand.
        </p>
        <div className="mb-4 grid gap-3 lg:grid-cols-2" data-testid="spend-sync">
          <div className="rounded-2xl border border-border p-4 text-sm">
            <p className="font-semibold">Google Ads</p>
            <p className="text-muted-foreground" data-testid="spend-sync-google">
              {sync.google ? `Connected · last sent ${istStamp(new Date(sync.google.at))} by the ${sync.google.via}` : "Not connected yet: set up the script once (3 minutes)."}
            </p>
            <details className="mt-2" open={!sync.google}>
              <summary className="cursor-pointer text-xs font-semibold">How to set up the Google Ads script</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
                <li>
                  Click <b>Copy Google Ads script</b> below (keep it private: it can write ad spend here). It sends your spend every hour and, once a day at 9 am, uploads paid orders from Google ad clicks to the <b>&ldquo;Website purchase (orders)&rdquo;</b> conversion. Updating from an older script? Open it, select all, paste this one and Save.
                </li>
                <li>
                  Google Ads → <b>Tools</b> → <b>Bulk actions</b> → <b>Scripts</b> → <b>+</b> → <b>New script</b>.
                </li>
                <li>Select everything in the editor, paste, and name it &ldquo;Yours3D ad spend&rdquo;.</li>
                <li>
                  <b>Authorize</b> (allow it for your Google account), then <b>Preview</b>: the log should show &ldquo;Website answered 200&rdquo; and a &ldquo;Purchases:&rdquo; line.
                </li>
                <li>
                  <b>Save</b>, close, then set its <b>Frequency</b> to <b>Hourly</b>.
                </li>
              </ol>
              <div className="mt-3">
                {syncKey ? (
                  <CopyTextButton text={googleAdsScript(siteBase(), syncKey)} label="Copy Google Ads script" testId="copy-google-script" />
                ) : (
                  <p className="text-xs text-destructive">The server has no sync key (ADMIN_PASSWORD / AD_SPEND_SYNC_KEY).</p>
                )}
              </div>
            </details>
          </div>
          <div className="rounded-2xl border border-border p-4 text-sm">
            <p className="font-semibold">Meta ads</p>
            <p className={cn(sync.meta && !sync.meta.ok ? "text-destructive" : "text-muted-foreground")} data-testid="spend-sync-meta">
              {sync.meta?.ok
                ? `Connected · read from Meta's API ${istStamp(new Date(sync.meta.at))}`
                : sync.meta?.error
                  ? `Not reading yet: ${sync.meta.error}`
                  : "Not connected yet."}
            </p>
            {!sync.meta?.ok && (
              <p className="mt-1 text-xs text-muted-foreground">
                {meta.adsToken ? "Check the access key in " : "Add an access key with \u201cads_read\u201d in "}
                <Link href="/admin/meta#ad-spend" className="font-semibold underline">
                  Settings → Meta setup
                </Link>
                {meta.adsToken ? "." : " (steps are there)."}
              </p>
            )}
            {(meta.adsToken || meta.capiToken) && (
              <div className="mt-3">
                <RefreshMetaSpendButton />
              </div>
            )}
          </div>
        </div>
        <AdSpendForm today={r.today} />
        {r.spend.length > 0 && (
          <ul className="mt-4 divide-y divide-border text-sm" data-testid="ad-spend-list">
            {r.spend.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  {day(s.day)} · {s.channel === "Google" ? "Google Ads" : "Meta ads"}
                  {s.note ? <span className="text-muted-foreground"> · {s.note}</span> : null}
                </span>
                <span className="flex items-center gap-2">
                  <span className="font-semibold tabular-nums">{formatInr(s.amountInr)}</span>
                  <form action={deleteAdSpendAction.bind(null, s.id)}>
                    <button type="submit" aria-label="Delete spend row" className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive">
                      <Trash2 className="size-4" />
                    </button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
