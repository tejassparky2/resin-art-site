import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Images, MessagesSquare, Plus } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { listOwnerSessions } from "@/lib/data/sessions";
import { getOwnerId } from "@/lib/owner";
import { relativeTime } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My designs", robots: { index: false } };

/** This browser's design sessions, newest first. */
export default async function ChatsPage() {
  const sessions = await listOwnerSessions(await getOwnerId());
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">My designs</h1>
          <p className="mt-1 text-sm text-muted-foreground">Saved on this device. Pick up any design where you left off.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/images" className={buttonClass("outline", "sm")}>
            <Images /> My images
          </Link>
          <a href="/studio" className={buttonClass("primary", "sm")}>
            <Plus /> New design
          </a>
        </div>
      </header>
      {sessions.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed border-border bg-surface px-6 py-16 text-center">
          <MessagesSquare className="size-10 text-primary" />
          <p className="max-w-sm text-muted-foreground">No designs yet. Start one and it will show up here.</p>
          <a href="/studio" className={buttonClass("primary", "md")}>Start designing</a>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link href={`/s/${s.id}`} className="group flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-muted/60">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{s.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.messageCount} message{s.messageCount === 1 ? "" : "s"} · {relativeTime(s.updatedAt)}
                  </p>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
