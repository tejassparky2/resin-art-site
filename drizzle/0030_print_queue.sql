-- Print queue (owner, 17 Dec 2026): what to print next, per printer, in Admin → Orders → Print queue.
CREATE TABLE IF NOT EXISTS "print_jobs" (
  "id" text PRIMARY KEY NOT NULL,
  "key" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "size_mm" integer,
  "urgent" boolean DEFAULT false NOT NULL,
  "order_id" text,
  "ship_by" text,
  "shipped_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "print_jobs_order_idx" ON "print_jobs" ("order_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "print_pieces" (
  "id" text PRIMARY KEY NOT NULL,
  "job_id" text NOT NULL REFERENCES "print_jobs"("id") ON DELETE CASCADE,
  "key" text NOT NULL,
  "name" text NOT NULL,
  "printer" text,
  "hours" double precision,
  "state" text DEFAULT 'ask' NOT NULL,
  "why" text DEFAULT '' NOT NULL,
  "pauses" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "file_key" text,
  "sort" integer DEFAULT 0 NOT NULL,
  "started_at" timestamp with time zone,
  "printed_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "print_pieces_job_key" UNIQUE("job_id","key")
);
