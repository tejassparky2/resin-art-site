-- Payment-link orders (owner, 17 Dec 2026): the design the customer approved, and the photos they upload
-- on the pay page, so the order card shows their own piece instead of the product picture.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "approved_image_url" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "photos" jsonb DEFAULT '[]'::jsonb NOT NULL;
