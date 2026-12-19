-- Order source from every clue (owner, 8 Dec 2026): a one-way key of the visitor's connection + device type
-- on each analytics event, so a "Direct" order can be tied to a Google/ChatGPT visit on the same phone. No IP is stored.
ALTER TABLE "analytics_events" ADD COLUMN IF NOT EXISTS "net_key" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analytics_net_key_idx" ON "analytics_events" USING btree ("net_key");
