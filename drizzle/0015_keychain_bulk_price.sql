-- Owner (2 Nov 2026): custom keychains are ₹999 each, ₹499 each for 10 or more.
UPDATE "products"
SET "sizes" = (SELECT jsonb_agg(s || '{"bulkMinQty":10,"bulkPriceInr":499}'::jsonb) FROM jsonb_array_elements("sizes") s)
WHERE "id" = 'custom-keychains' AND jsonb_array_length("sizes") > 0;
