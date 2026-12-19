-- What the U1 itself says about the print, and the 3MF object name its file starts with ("f4-boy" in "f4-boy_PLA_7h16m.gcode") (owner, 18 Dec 2026).
ALTER TABLE "print_pieces" ADD COLUMN IF NOT EXISTS "live" jsonb;--> statement-breakpoint
ALTER TABLE "print_pieces" ADD COLUMN IF NOT EXISTS "print_name" text;
