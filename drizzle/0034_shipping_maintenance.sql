-- Courier + tracking number per order, print hours and maintenance per printer (owner, 17 Dec 2026).
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "courier" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "tracking_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "sent_on" text;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "printer_hours" (
  "id" text PRIMARY KEY NOT NULL,
  "printer" text NOT NULL,
  "hours" double precision NOT NULL,
  "what" text NOT NULL,
  "piece_id" text,
  "failed" boolean DEFAULT false NOT NULL,
  "at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "printer_hours_piece_idx" ON "printer_hours" ("piece_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "printer_service" (
  "id" text PRIMARY KEY NOT NULL,
  "printer" text NOT NULL,
  "kind" text NOT NULL,
  "done_on" text NOT NULL,
  "at" timestamp with time zone DEFAULT now() NOT NULL
);
