-- When each filament pause was really continued: later pauses and the finish move by the waiting time (owner, 17 Dec 2026).
ALTER TABLE "print_pieces" ADD COLUMN IF NOT EXISTS "resumes" jsonb DEFAULT '[]'::jsonb NOT NULL;
