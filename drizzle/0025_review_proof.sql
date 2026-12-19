-- Review proof (owner, 5 Dec 2026): a screenshot of the customer's own WhatsApp message, shown under
-- their review so visitors can see it is real. Added by the owner in Admin → Reviews.
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "proof_url" text;
