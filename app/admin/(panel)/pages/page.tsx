import Link from "next/link";
import { PolicyForm } from "@/components/admin/forms";
import { getPolicies } from "@/lib/data/site";
import { POLICY_DRAFTS, POLICY_PAGES } from "@/lib/policies";

export const dynamic = "force-dynamic";

export default async function AdminPages() {
  const policies = await getPolicies();
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Pages</p>
        <h1 className="text-3xl font-extrabold">Store policies</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Payment gateways (Cashfree) and customers expect clear Terms, Refund and Shipping pages. Start from the draft, replace every
          <span className="font-mono"> [[placeholder]] </span>
          with your own rules, then publish. Published pages appear in the footer, and the design assistant quotes them when customers ask.
          Your <Link href="/contact" target="_blank" className="font-semibold text-primary underline">Contact page</Link> is built automatically from{" "}
          <Link href="/admin/settings" className="font-semibold text-primary underline">Settings</Link>.
        </p>
      </div>
      {POLICY_PAGES.map((p) => (
        <section key={p.slug} className="rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
          <PolicyForm
            slug={p.slug}
            title={p.title}
            initialBody={policies[p.slug].body}
            initialPublished={policies[p.slug].published}
            draft={POLICY_DRAFTS[p.slug]}
          />
        </section>
      ))}
    </div>
  );
}
