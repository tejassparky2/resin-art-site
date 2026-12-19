-- Images on the trust's OpenAI API credits (owner, 8 Dec 2026): each ai_usage row says which provider
-- did the work and whether it was chat or an image, so Profit counts only what is paid outside the plans.
ALTER TABLE "ai_usage" ADD COLUMN IF NOT EXISTS "provider" text;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN IF NOT EXISTS "kind" text;
