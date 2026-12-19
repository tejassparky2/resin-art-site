-- Studio orders ask for the delivery address (owner, 11 Nov 2026): the order
-- card saves it on the design chat and each order placed there copies it.
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "shipping" jsonb;
