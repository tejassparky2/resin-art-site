import { Building2 } from "lucide-react";
import { setCorporateStatusAction } from "@/app/admin/actions";
import { SubmitButton } from "@/components/admin/forms";
import { Badge } from "@/components/ui/primitives";
import { listCorporateEnquiries } from "@/lib/data/corporate";
import { formatIst, formatPhone, waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

const TONE = { new: "sun", quoted: "default", won: "mint", lost: "default" } as const;

export default async function AdminCorporate() {
  const rows = await listCorporateEnquiries();
  const open = rows.filter((r) => r.status === "new").length;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Corporate</p>
        <h1 className="text-3xl font-extrabold">Bulk &amp; corporate enquiries</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Enquiries from /corporate-gifts. Each one is also sent to your phone. Reply on WhatsApp with a per-piece price and a date, then mark it quoted, won or lost.
        </p>
      </div>
      {open > 0 && <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold">{open} enquir{open === 1 ? "y" : "ies"} waiting for a quote</p>}
      {rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface px-6 py-14 text-center text-sm text-muted-foreground">
          <Building2 className="mx-auto mb-2 size-7 text-accent" />
          No corporate enquiries yet. Share yours3dindia.com/corporate-gifts with HR and admin contacts.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((r) => (
            <article key={r.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]" data-testid="admin-corporate">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={TONE[r.status]}>{r.status}</Badge>
                <span className="text-xs text-muted-foreground">{formatIst(r.createdAt)}</span>
              </div>
              <p className="text-lg font-bold">{r.company} · {r.quantity ?? "?"} × {r.kind || "pieces"}</p>
              <p className="text-sm">
                {r.name} ·{" "}
                <a className="font-semibold text-[#0b7a5b] underline" href={waLink(r.phone, `Hi ${r.name}, Tejas from Yours3D here about the ${r.company} enquiry (${r.quantity ?? ""} × ${r.kind}).`)} target="_blank" rel="noopener noreferrer">
                  WhatsApp {formatPhone(r.phone)}
                </a>
                {r.email && <> · <a className="underline" href={`mailto:${r.email}`}>{r.email}</a></>}
                {r.needBy && <> · needed by <span className="font-semibold">{r.needBy}</span></>}
              </p>
              {r.message && <p className="text-sm whitespace-pre-line text-muted-foreground">{r.message}</p>}
              <form action={setCorporateStatusAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={r.id} />
                {(["new", "quoted", "won", "lost"] as const).filter((s) => s !== r.status).map((s) => (
                  <SubmitButton key={s} name="status" value={s} className="text-xs">
                    Mark {s}
                  </SubmitButton>
                ))}
              </form>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
