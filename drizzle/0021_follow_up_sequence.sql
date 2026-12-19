-- Follow-up sequence for studio leads (owner, 11 Nov 2026: "Yes" to the sales
-- plan's follow-up tools). Up to 4 WhatsApp touches per lead, a "due" time for
-- the next one, Telegram reminders, and "lead to first message" minutes.
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "lead_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "follow_up_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "first_follow_up_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "last_follow_up_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "follow_up_stopped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "follow_up_reminded" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Leads from before this: the number was given at the start of the chat.
UPDATE "sessions" SET "lead_at" = "created_at" WHERE "customer_whatsapp" IS NOT NULL AND "lead_at" IS NULL;--> statement-breakpoint
-- Leads already followed up before the sequence existed don't come back for message 2.
UPDATE "sessions" SET "follow_up_stopped_at" = now() WHERE "followed_up_at" IS NOT NULL AND "follow_up_stopped_at" IS NULL;
