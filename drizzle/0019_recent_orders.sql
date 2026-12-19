-- Gallery photos become "Recent orders" (owner, 10 Nov 2026): each finished
-- piece can carry the city it went to, the product, the order it came from,
-- and when the customer agreed to show it.
ALTER TABLE "gallery_items" ADD COLUMN IF NOT EXISTS "city" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "gallery_items" ADD COLUMN IF NOT EXISTS "product_id" text;--> statement-breakpoint
ALTER TABLE "gallery_items" ADD COLUMN IF NOT EXISTS "order_id" text;--> statement-breakpoint
ALTER TABLE "gallery_items" ADD COLUMN IF NOT EXISTS "consent_at" timestamp with time zone;
