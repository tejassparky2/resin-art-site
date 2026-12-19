-- Customer order update emails sent through Brevo, once each (owner, 18 Dec 2026).
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "emails_sent" jsonb DEFAULT '{}'::jsonb NOT NULL;
