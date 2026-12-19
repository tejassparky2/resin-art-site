import { Trash2 } from "lucide-react";
import { deleteFaqAction } from "@/app/admin/actions";
import { ConfirmAction, FaqForm, SettingsForm, UpiSettingsForm } from "@/components/admin/forms";
import { getSettings, listFaqs } from "@/lib/data/site";

export const dynamic = "force-dynamic";

export default async function AdminSettings() {
  const [settings, faqs] = await Promise.all([getSettings(), listFaqs()]);
  return (
    <div className="space-y-10">
      <section className="space-y-5">
        <div>
          <p className="text-sm font-bold tracking-wider text-accent uppercase">Settings</p>
          <h1 className="text-3xl font-extrabold">Business details</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Used across the website and by the AI assistant. Anything left empty is simply hidden — the assistant will say your team will confirm instead of guessing.
          </p>
        </div>
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
          <SettingsForm settings={settings} />
        </div>
      </section>

      <section className="space-y-5" id="upi">
        <div>
          <h2 className="text-2xl font-extrabold">UPI payments</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Take payments straight to your UPI ID — useful while your payment gateway is waiting for approval.
          </p>
        </div>
        <div className="rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
          <UpiSettingsForm settings={settings} />
        </div>
      </section>

      <section className="space-y-5">
        <div>
          <h2 className="text-2xl font-extrabold">FAQ</h2>
          <p className="mt-1 text-sm text-muted-foreground">Shown at the bottom of your home page.</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {faqs.map((f) => (
            <div key={f.id} className="space-y-2 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]" data-testid="admin-faq">
              <FaqForm faq={f} />
              <ConfirmAction action={deleteFaqAction.bind(null, f.id)} confirm="Delete this question?" className="text-destructive">
                <Trash2 /> Delete
              </ConfirmAction>
            </div>
          ))}
          <div className="rounded-3xl border border-dashed border-primary/40 bg-primary-soft/40 p-5">
            <h3 className="mb-3 font-bold">Add a question</h3>
            <FaqForm key={faqs.length} />
          </div>
        </div>
      </section>
    </div>
  );
}
