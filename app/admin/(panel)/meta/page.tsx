import { CheckCircle2, ExternalLink } from "lucide-react";
import { MetaSettingsForm, MetaSpendForm, MetaTestButton } from "@/components/admin/forms";
import { getSpendSyncStatus } from "@/lib/ad-spend-sync";
import { Badge } from "@/components/ui/primitives";
import { getMetaConfig, isPixelId } from "@/lib/meta";

export const dynamic = "force-dynamic";

const EVENTS: [string, string, string][] = [
  ["PageView", "every page", "browser"],
  ["ViewContent", "product page opened", "browser"],
  ["CustomizeProduct", "AI preview created in the studio", "browser + server"],
  ["AddToCart", "Add to cart", "browser"],
  ["InitiateCheckout", "checkout form submitted", "browser + server"],
  ["Purchase", "order paid through Cashfree (or marked paid in Orders, e.g. a bank transfer)", "browser + server"],
  ["Lead", "corporate enquiry sent", "browser + server"],
  ["Contact", "any WhatsApp button tapped", "browser"],
];

export default async function AdminMeta() {
  const [c, sync] = await Promise.all([getMetaConfig(), getSpendSyncStatus()]);
  const pixelOn = isPixelId(c.pixelId);
  const capiOn = pixelOn && Boolean(c.capiToken);
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Meta ads</p>
        <h1 className="text-3xl font-extrabold">Meta Pixel &amp; Conversions API</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Tells Meta (Facebook / Instagram ads) what visitors do on the site, so ads can be shown to people likely to buy and you can see which ads
          bring orders. The browser Pixel and the server send each important event with the same ID, so Meta counts it once.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone={pixelOn ? "mint" : "sun"}>{pixelOn ? "Pixel on" : "Pixel off"}</Badge>
          <Badge tone={capiOn ? "mint" : "sun"}>{capiOn ? "Conversions API on" : "Conversions API off"}</Badge>
          {c.testEventCode && <Badge tone="sun">Test mode: clear the test code when done</Badge>}
        </div>
      </div>

      <section className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
        <MetaSettingsForm pixelId={c.pixelId} hasToken={Boolean(c.capiToken)} testEventCode={c.testEventCode} domainVerification={c.domainVerification} />
        {capiOn && (
          <div className="mt-5 border-t border-border pt-4">
            <MetaTestButton />
          </div>
        )}
      </section>

      <section id="ad-spend" className="scroll-mt-24 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-bold">Ad spend (for Admin → Analytics → Ads)</h2>
          <Badge tone={sync.meta?.ok ? "mint" : "sun"}>{sync.meta?.ok ? "Reading spend" : "Not reading spend yet"}</Badge>
        </div>
        <p className="mt-1 mb-4 max-w-2xl text-sm text-muted-foreground">
          The website reads what Meta spent each day (last 7 days) from Meta&apos;s Marketing API, so cost per lead and per order fill in by
          themselves. It only reads; it can&apos;t change ads or budgets.
          {sync.meta && !sync.meta.ok && sync.meta.error ? <span className="mt-1 block text-destructive">Last try: {sync.meta.error}</span> : null}
        </p>
        <MetaSpendForm hasKey={Boolean(c.adsToken)} adAccountId={c.adAccountId} />
        <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            <a className="inline-flex items-center gap-1 font-semibold text-foreground underline" href="https://developers.facebook.com/apps/creation/" target="_blank" rel="noopener noreferrer">
              Meta for Developers → Create app <ExternalLink className="size-3.5" />
            </a>{" "}
            → use case <b>Create &amp; manage ads with Marketing API</b> → name it &ldquo;Yours3D spend&rdquo; → connect it to your Yours3D business portfolio.
          </li>
          <li>
            <a className="inline-flex items-center gap-1 font-semibold text-foreground underline" href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener noreferrer">
              Business settings → Users → System users <ExternalLink className="size-3.5" />
            </a>{" "}
            → <b>Add</b> → name &ldquo;Spend reader&rdquo;, role <b>Employee</b>.
          </li>
          <li>
            On that system user: <b>Assign assets</b> → <b>Ad accounts</b> → the Yours3D ad account → <b>View performance</b> only. Also assign the
            &ldquo;Yours3D spend&rdquo; app.
          </li>
          <li>
            <b>Generate token</b> → app &ldquo;Yours3D spend&rdquo; → expiry <b>Never</b> → permission <b>ads_read</b> only → copy it into the box
            above, with the ad account ID (the number after <code>act=</code> in Ads Manager), and save.
          </li>
        </ol>
      </section>

      <section className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
        <h2 className="font-bold">Where to find these</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            <a className="inline-flex items-center gap-1 font-semibold text-foreground underline" href="https://business.facebook.com/events_manager2" target="_blank" rel="noopener noreferrer">
              Events Manager <ExternalLink className="size-3.5" />
            </a>{" "}
            → <b>Connect data</b> → <b>Web</b> → name it &ldquo;Yours3D website&rdquo; → copy the <b>Dataset / Pixel ID</b>.
          </li>
          <li>Same dataset → <b>Settings</b> → <b>Conversions API</b> → <b>Generate access token</b> → copy it here.</li>
          <li>Testing: dataset → <b>Test events</b> → copy the code (TEST…) → save it here → browse the site → events appear there. Clear the code afterwards.</li>
          <li>Business settings → <b>Brand safety → Domains</b> → add yours3dindia.com → choose <b>meta-tag</b> → paste only the content code here.</li>
        </ol>
      </section>

      <section className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
        <h2 className="font-bold">Events sent</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {EVENTS.map(([name, when, via]) => (
            <li key={name} className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="size-4 text-mint" />
              <span className="font-semibold">{name}</span>
              <span className="text-muted-foreground">— {when}</span>
              <span className="text-xs text-muted-foreground">({via})</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
