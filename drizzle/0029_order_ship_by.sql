-- The day the owner plans to ship an order (YYYY-MM-DD), picked in Admin → Orders (17 Dec 2026). Not shown to customers.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "ship_by" text;
