import Link from "next/link";
import { BadgeCheck, Check, EyeOff, Star, Trash2, Undo2 } from "lucide-react";
import { deleteReviewAction, setReviewStatusAction } from "@/app/admin/actions";
import { CustomerReviewForm, ReviewProofForm, ReviewReplyForm, SubmitButton } from "@/components/admin/forms";
import { Stars } from "@/components/site/reviews";
import { ZoomableImage } from "@/components/studio/cards";
import { Badge } from "@/components/ui/primitives";
import { listReviewsAdmin } from "@/lib/data/reviews";
import { listProducts } from "@/lib/data/site";
import { formatIst } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminReviews() {
  const [reviews, products] = await Promise.all([listReviewsAdmin(), listProducts({ includeInactive: true })]);
  const names = new Map(products.map((p) => [p.id, p.name]));
  const pending = reviews.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Reviews</p>
        <h1 className="text-3xl font-extrabold">Customer reviews</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          New reviews wait here until you approve them — only approved reviews appear on the site (and in Google results). Customers can
          review from any product page, and from their order page once it&apos;s shipped (shown as “Verified buyer”).
        </p>
      </div>
      <details className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]" open={reviews.length === 0}>
        <summary className="cursor-pointer font-bold">➕ Add a review from a real customer (WhatsApp, Instagram, in person)</summary>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Past customers who praised your work on WhatsApp or Instagram? With their permission, paste their exact words here — they appear as
          “Verified customer · via WhatsApp”. Five real reviews make a product about 270% more likely to be bought.
        </p>
        <div className="mt-4">
          <CustomerReviewForm products={products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }))} />
        </div>
      </details>
      {pending > 0 && (
        <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold">
          {pending} review{pending === 1 ? "" : "s"} waiting for approval
        </p>
      )}
      {reviews.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface px-6 py-14 text-center text-sm text-muted-foreground">
          <Star className="mx-auto mb-2 size-7 text-accent" />
          No reviews yet. Share your product page or order link with happy customers.
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <article key={r.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]" data-testid="admin-review">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={r.status === "approved" ? "mint" : r.status === "pending" ? "sun" : "default"}>
                  {r.status === "approved" ? "Live on site" : r.status === "pending" ? "Waiting for approval" : "Hidden"}
                </Badge>
                <Stars value={r.rating} label={`${r.rating} out of 5 stars`} />
                {r.orderId && (
                  <Link href={`/order/${r.orderId}`} target="_blank" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0b7a5b]">
                    <BadgeCheck className="size-3.5" /> Verified buyer
                  </Link>
                )}
                <span className="text-xs text-muted-foreground">
                  {r.productId ? names.get(r.productId) ?? r.productId : "Shop review"} · {formatIst(new Date(r.createdAt))}
                </span>
              </div>
              <div className="flex gap-4">
                {r.photoUrl && (
                  <ZoomableImage src={r.photoUrl} alt={`Photo from ${r.name}`} triggerClassName="shrink-0" className="size-20 rounded-2xl border border-border object-cover" />
                )}
                <div className="min-w-0">
                  <p className="whitespace-pre-line break-words">{r.body}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    — <span className="font-semibold text-foreground">{r.name}</span>
                    {r.city && `, ${r.city}`}
                    {r.ip && <span className="font-mono text-xs"> · IP {r.ip}</span>}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {r.status !== "approved" && (
                  <form action={setReviewStatusAction.bind(null, r.id, "approved")}>
                    <SubmitButton size="sm"><Check /> Approve</SubmitButton>
                  </form>
                )}
                {r.status === "approved" && (
                  <form action={setReviewStatusAction.bind(null, r.id, "hidden")}>
                    <SubmitButton size="sm" variant="outline"><EyeOff /> Hide</SubmitButton>
                  </form>
                )}
                {r.status === "hidden" && (
                  <form action={setReviewStatusAction.bind(null, r.id, "pending")}>
                    <SubmitButton size="sm" variant="ghost"><Undo2 /> Back to pending</SubmitButton>
                  </form>
                )}
                {r.status === "pending" && (
                  <form action={setReviewStatusAction.bind(null, r.id, "hidden")}>
                    <SubmitButton size="sm" variant="ghost"><EyeOff /> Don&apos;t publish</SubmitButton>
                  </form>
                )}
                <form action={deleteReviewAction.bind(null, r.id)}>
                  <SubmitButton size="sm" variant="ghost"><Trash2 /> Delete</SubmitButton>
                </form>
              </div>
              <ReviewReplyForm id={r.id} reply={r.reply} />
              <ReviewProofForm id={r.id} proofUrl={r.proofUrl} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
