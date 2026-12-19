CREATE TABLE "carts" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"lines" jsonb NOT NULL,
	"item_count" integer DEFAULT 0 NOT NULL,
	"value_inr" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"order_id" text,
	"customer_name" text,
	"customer_phone" text,
	"checkout_at" timestamp with time zone,
	"followed_up_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "carts_owner_id_unique" UNIQUE("owner_id")
);
--> statement-breakpoint
CREATE TABLE "shop_events" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "carts_status_updated_idx" ON "carts" USING btree ("status","updated_at");--> statement-breakpoint
CREATE INDEX "shop_events_type_created_idx" ON "shop_events" USING btree ("type","created_at");