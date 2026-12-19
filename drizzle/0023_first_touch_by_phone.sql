-- First touch wins across browsers (20 Nov 2026, order #00027): an order whose own
-- visit came from one place (Google search) gets the source its WhatsApp number
-- arrived from earlier (a ChatGPT studio chat), when that earlier arrival is older.
-- Keeps the order's own ad click, click id, Google visitor and city. Orders whose own
-- visit was a paid ad, and unopened payment links, are left alone. Live check before
-- writing this: only #00027 matched.
WITH target AS (
	SELECT o."id", o."created_at", o."attribution" AS own, right(regexp_replace(o."whatsapp", '\D', '', 'g'), 10) AS digits
	FROM "orders" o
	WHERE o."attribution" IS NOT NULL AND COALESCE(o."attribution"->>'source', 'Direct') <> 'Direct'
		AND COALESCE(o."attribution"->>'medium', '') <> 'ad'
		AND length(regexp_replace(o."whatsapp", '\D', '', 'g')) >= 10
),
cand AS (
	SELECT t."id" AS order_id, s."attribution" AS a, s."created_at" AS seen
	FROM target t
	JOIN "sessions" s ON s."customer_whatsapp" IS NOT NULL
		AND right(regexp_replace(s."customer_whatsapp", '\D', '', 'g'), 10) = t.digits
		AND s."created_at" <= t."created_at"
	WHERE s."attribution" IS NOT NULL AND COALESCE(s."attribution"->>'source', 'Direct') <> 'Direct'
		AND COALESCE(s."attribution"->>'medium', '') <> 'ad'
	UNION ALL
	SELECT t."id", p."attribution", p."created_at"
	FROM target t
	JOIN "orders" p ON p."id" <> t."id"
		AND right(regexp_replace(p."whatsapp", '\D', '', 'g'), 10) = t.digits
		AND p."created_at" < t."created_at"
	WHERE p."attribution" IS NOT NULL AND COALESCE(p."attribution"->>'source', 'Direct') <> 'Direct'
		AND COALESCE(p."attribution"->>'medium', '') <> 'ad'
),
best AS (
	SELECT DISTINCT ON (order_id) order_id, a FROM cand ORDER BY order_id, seen ASC
)
UPDATE "orders" o
SET "attribution" = (best.a - 'ad' - 'ga' - 'clickId' - 'matched' - 'city')
	|| '{"matched":"phone"}'::jsonb
	|| jsonb_strip_nulls(jsonb_build_object(
		'ad', o."attribution"->'ad',
		'clickId', o."attribution"->'clickId',
		'ga', o."attribution"->'ga',
		'city', COALESCE(o."attribution"->'city', best.a->'city')))
FROM best, target t
WHERE o."id" = best.order_id AND t."id" = o."id"
	AND best.a->>'source' <> t.own->>'source'
	AND (best.a->>'at') < (t.own->>'at');
