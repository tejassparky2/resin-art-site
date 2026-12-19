-- Run 0018 again (12 Nov 2026). From 7 Nov the live lookup that gives an "Unknown" order the
-- source its WhatsApp number first came from (sourceByPhone) failed silently: it passed a JS
-- Date inside a raw SQL fragment, which the live driver refuses. That is fixed in code; this
-- corrects the orders placed in between. Same statement as 0018, which only touches orders
-- with no source / Direct, so running it again changes nothing else.
WITH target AS (
	SELECT o."id", o."created_at", right(regexp_replace(o."whatsapp", '\D', '', 'g'), 10) AS digits
	FROM "orders" o
	WHERE (o."attribution" IS NULL OR o."attribution"->>'source' = 'Direct')
		AND length(regexp_replace(o."whatsapp", '\D', '', 'g')) >= 10
		AND NOT (o."source" = 'custom' AND o."attribution" IS NULL AND o."paid_at" IS NULL)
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
FROM best
WHERE o."id" = best.order_id;
