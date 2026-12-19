/**
 * Structured logging: one JSON object per line so hosting log search can
 * filter by event/level. Use for things worth noticing in production.
 */
type Level = "info" | "warn" | "error";

export function log(level: Level, event: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, event, ...fields, at: new Date().toISOString() });
  if (level === "error") console.error(line);
  else if (process.env.NODE_ENV !== "test") console.log(line);
}

export function errStr(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}
