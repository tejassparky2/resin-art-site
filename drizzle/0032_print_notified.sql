-- Which Telegram print messages were already sent for this print (owner, 17 Dec 2026: separate print bot).
ALTER TABLE "print_pieces" ADD COLUMN IF NOT EXISTS "notified" jsonb DEFAULT '[]'::jsonb NOT NULL;
