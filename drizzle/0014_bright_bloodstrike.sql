CREATE TABLE "source_hints" (
	"key" text PRIMARY KEY NOT NULL,
	"attribution" jsonb NOT NULL,
	"visitor_id" text,
	"ts" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "source_hints_ts_idx" ON "source_hints" USING btree ("ts");