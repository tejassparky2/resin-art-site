CREATE TABLE "analytics_events" (
	"id" text PRIMARY KEY NOT NULL,
	"ts" timestamp with time zone DEFAULT now() NOT NULL,
	"visitor_id" text NOT NULL,
	"session_id" text NOT NULL,
	"name" text NOT NULL,
	"path" text NOT NULL,
	"source" text NOT NULL,
	"medium" text NOT NULL,
	"campaign" text,
	"referrer" text,
	"landing" text,
	"device" text NOT NULL,
	"browser" text,
	"os" text,
	"country" text,
	"region" text,
	"city" text,
	"product_id" text,
	"value_inr" integer,
	"new_visitor" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX "analytics_ts_idx" ON "analytics_events" USING btree ("ts");--> statement-breakpoint
CREATE INDEX "analytics_session_idx" ON "analytics_events" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "analytics_name_ts_idx" ON "analytics_events" USING btree ("name","ts");