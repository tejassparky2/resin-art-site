CREATE TABLE "ai_usage" (
	"id" text PRIMARY KEY NOT NULL,
	"ts" timestamp with time zone DEFAULT now() NOT NULL,
	"session_id" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ai_usage_ts_idx" ON "ai_usage" USING btree ("ts");--> statement-breakpoint
CREATE INDEX "ai_usage_session_idx" ON "ai_usage" USING btree ("session_id");