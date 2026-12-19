ALTER TABLE "orders" ADD COLUMN "progress" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "referral_code" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "referrer_order_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "discount_inr" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "source" text DEFAULT 'site' NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "source_note" text DEFAULT '' NOT NULL;