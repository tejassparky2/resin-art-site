import Link from "next/link";
import { listAllSessions } from "@/lib/data/sessions";
import { SourceBadge } from "@/components/admin/source-badge";
import { EDIT_USD, PREVIEW_USD } from "@/lib/ai/costs";
import { formatIst, formatPhone } from "@/lib/utils";
import { setStudioBlockAction } from "@/app/admin/actions";
import { getStudioBlocks, isBlockedBy } from "@/lib/studio-block";

export const dynamic = "force-dynamic";

export default async function AdminSessions() {
  const [sessions, blocks] = await Promise.all([listAllSessions(300), getStudioBlocks()]);
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Studio</p>
        <h1 className="text-3xl font-extrabold">Design chats</h1>
        <p className="mt-1 text-sm text-muted-foreground">Every studio conversation, newest first. Cost combines recorded AI chat spend with estimated image spend. Block stops that browser and WhatsApp number from using the studio.</p>
        <p className="mt-1 text-sm"><Link prefetch={false} href="/admin/customers" className="text-accent underline underline-offset-4">Customer list and CSV export</Link></p>
      </div>
      <div className="overflow-x-auto rounded-3xl border border-border bg-surface shadow-[var(--shadow-soft)]">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-semibold">Design</th>
              <th className="px-3 py-3 font-semibold">Customer</th>
              <th className="px-3 py-3 font-semibold">Came from</th>
              <th className="px-3 py-3 font-semibold">Messages</th>
              <th className="px-3 py-3 font-semibold">Images</th>
              <th className="px-3 py-3 font-semibold">~Cost</th>
              <th className="px-3 py-3 font-semibold">Last activity</th>
              <th className="px-5 py-3 font-semibold">Studio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sessions.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-8 text-center text-muted-foreground">No chats yet.</td>
              </tr>
            )}
            {sessions.map((s) => {
              const images = s.imageOps.previews * PREVIEW_USD + s.imageOps.edits * EDIT_USD;
              const total = s.costUsd + images;
              return (
                <tr key={s.id} className="hover:bg-muted/40">
                  <td className="max-w-72 px-5 py-3">
                    <Link prefetch={false} href={`/s/${s.id}`} target="_blank" className="block truncate font-semibold hover:text-primary">{s.title}</Link>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">
                    {s.customerName ? `${s.customerName} · ` : ""}
                    {s.customerWhatsapp ? formatPhone(s.customerWhatsapp) : "—"}
                  </td>
                  <td className="px-3 py-3">{s.attribution ? <SourceBadge attribution={s.attribution} /> : <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-3 py-3 text-muted-foreground">{s.messageCount}</td>
                  <td className="px-3 py-3 text-muted-foreground">{s.imageOps.previews} previews · {s.imageOps.edits} edits</td>
                  <td className="px-3 py-3 text-muted-foreground" title={`AI chat $${s.costUsd.toFixed(3)} (${s.inputTokens} in / ${s.outputTokens} out) + images ~$${images.toFixed(2)}`}>
                    {total > 0 ? `$${total.toFixed(2)}` : "—"}
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{formatIst(s.updatedAt)}</td>
                  <td className="px-5 py-3">
                    {isBlockedBy(blocks, { ownerId: s.ownerId, phones: [s.customerWhatsapp] }) ? (
                      <form action={setStudioBlockAction.bind(null, s.id, false)} className="flex items-center gap-2">
                        <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-bold text-destructive" data-testid="studio-blocked">Blocked</span>
                        <button type="submit" className="text-xs font-semibold underline underline-offset-2 hover:text-primary">Unblock</button>
                      </form>
                    ) : (
                      <form action={setStudioBlockAction.bind(null, s.id, true)}>
                        <button
                          type="submit"
                          className="rounded-full border border-border px-3 py-1 text-xs font-semibold hover:border-destructive hover:text-destructive"
                          title="Stops this browser and WhatsApp number from using the design studio"
                        >
                          Block
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
