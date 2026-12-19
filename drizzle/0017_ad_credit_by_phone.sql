-- Credit past orders to the ad their WhatsApp number came from (studio chat or
-- earlier order, within the 90 days before the order). See adTouchByPhone().
WITH cand AS (
	SELECT o."id" AS order_id, o."created_at" AS created_at,
		COALESCE(s."attribution"->'ad', CASE WHEN s."attribution"->>'medium' = 'ad' THEN jsonb_strip_nulls(jsonb_build_object(
			'source', s."attribution"->>'source', 'landing', s."attribution"->>'landing', 'at', s."attribution"->>'at',
			'term', s."attribution"->>'term', 'campaign', s."attribution"->>'campaign')) END) AS ad
	FROM "orders" o
	JOIN "sessions" s ON s."customer_whatsapp" IS NOT NULL
		AND length(regexp_replace(o."whatsapp", '\D', '', 'g')) >= 10
		AND right(regexp_replace(s."customer_whatsapp", '\D', '', 'g'), 10) = right(regexp_replace(o."whatsapp", '\D', '', 'g'), 10)
	WHERE o."attribution"->'ad' IS NULL AND COALESCE(o."attribution"->>'medium', '') <> 'ad'
),
timed AS (
	SELECT order_id, created_at, ad,
		CASE WHEN (ad->>'at') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' THEN (ad->>'at')::timestamptz END AS ad_at
	FROM cand WHERE ad IS NOT NULL
),
best AS (
	SELECT DISTINCT ON (order_id) order_id, ad
	FROM timed
	WHERE ad_at IS NOT NULL AND ad_at <= created_at AND ad_at >= created_at - interval '90 days'
	ORDER BY order_id, ad_at DESC
)
UPDATE "orders" o
SET "attribution" = jsonb_set(
	COALESCE(o."attribution", jsonb_build_object('source', best.ad->>'source', 'medium', 'ad', 'landing', best.ad->>'landing', 'at', best.ad->>'at')),
	'{ad}', best.ad || '{"via":"phone"}'::jsonb)
FROM best
WHERE o."id" = best.order_id;
