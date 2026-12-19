/**
 * Shown the moment an admin tab is tapped, while the page loads on the server.
 * Without it a slow page (e.g. the Dashboard) looked like the tap did nothing.
 */
export default function AdminLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading" data-testid="admin-loading">
      <div className="space-y-2">
        <div className="h-4 w-24 animate-pulse rounded-full bg-muted" />
        <div className="h-8 w-56 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-3xl border border-border bg-surface" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-3xl border border-border bg-surface" />
    </div>
  );
}
