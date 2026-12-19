import { getSession, isTurnActive, loadMessages } from "@/lib/data/sessions";
import { UUID_RE } from "@/lib/utils";

/**
 * Persisted conversation, for client-side recovery after a dropped
 * connection. `active` is true while the server is still generating.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Invalid session" }, { status: 400 });
  const [messages, session] = await Promise.all([loadMessages(id), getSession(id)]);
  const active = isTurnActive(session);
  // An open chat checks every few seconds for team messages (?have=<count>): send nothing when nothing changed.
  const have = new URL(req.url).searchParams.get("have");
  if (have !== null && Number(have) === messages.length) return Response.json({ active, unchanged: true }, { headers: { "Cache-Control": "no-store" } });
  return Response.json({ messages, active }, { headers: { "Cache-Control": "no-store" } });
}
