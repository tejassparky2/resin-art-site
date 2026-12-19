-- Filament stock (owner, 17 Dec 2026): colours, their spools, and what each print took off.
CREATE TABLE IF NOT EXISTS "filaments" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL UNIQUE,
  "hex" text,
  "maker" text DEFAULT '' NOT NULL,
  "note" text DEFAULT '' NOT NULL,
  "low_grams" integer DEFAULT 150 NOT NULL,
  "low_sent" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "filament_spools" (
  "id" text PRIMARY KEY NOT NULL,
  "filament_id" text NOT NULL REFERENCES "filaments"("id") ON DELETE CASCADE,
  "key" text NOT NULL,
  "place" text DEFAULT 'sealed' NOT NULL,
  "grams" double precision,
  "about" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "filament_spools_key" UNIQUE("filament_id","key")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "filament_log" (
  "id" text PRIMARY KEY NOT NULL,
  "filament_id" text NOT NULL REFERENCES "filaments"("id") ON DELETE CASCADE,
  "spool_id" text,
  "change" double precision,
  "what" text NOT NULL,
  "at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "filament_log_at_idx" ON "filament_log" ("filament_id","at");--> statement-breakpoint
ALTER TABLE "print_pieces" ADD COLUMN IF NOT EXISTS "grams" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "print_pieces" ADD COLUMN IF NOT EXISTS "taken" jsonb;
