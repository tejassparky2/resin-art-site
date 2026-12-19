-- Stop or Later tapped on the owner's Print alarm app, for the pause the printer waits at (owner, 18 Dec 2026).
ALTER TABLE "print_pieces" ADD COLUMN IF NOT EXISTS "alarm_mark" jsonb;
