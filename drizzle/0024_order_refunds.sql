-- "Refunded" order status (20 Nov 2026): how much went back and when. Status is plain text, so no enum change.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "refunded_inr" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "refunded_at" timestamp with time zone;
