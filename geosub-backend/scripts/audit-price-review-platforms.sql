-- Read-only diagnostic. Both checks use a single snapshot of the current database.
-- matching_records counts approved observations in the first check and published
-- region prices in the second. A check with zero matches returns one empty detail row.
--
-- A platform mismatch is evidence in a surviving observation-to-price link, not
-- a count of distinct historical overwrites. Missing or unresolvable links cannot
-- be tested. A baseline mismatch reports current drift, not the original cause.
WITH approved_links AS (
  SELECT po.*,
         BTRIM(po.raw_payload -> 'automatic_review' ->> 'region_price_id') AS automatic_id,
         BTRIM(po.raw_payload ->> 'promoted_region_price_id') AS promoted_id
  FROM price_observations po
  WHERE po.status = 'approved'
),
linked_observations AS (
  SELECT po.*,
         CASE WHEN pg_input_is_valid(po.automatic_id, 'uuid') THEN po.automatic_id::uuid
              WHEN pg_input_is_valid(po.promoted_id, 'uuid') THEN po.promoted_id::uuid
         END AS linked_price_id
  FROM approved_links po
),
published_us_prices AS (
  SELECT us.id, us.plan_id, us.billing_platform, us.price_type, us.price_usd
  FROM region_prices us
  JOIN countries country ON country.id = us.country_id
  WHERE country.code = 'US' AND us.status = 'published'
),
findings AS (
  SELECT 'approved_platform_mismatch' AS check_name,
         po.product_id, po.plan_id, po.country_id, rp.id AS region_price_id,
         po.id AS observation_id, po.observed_at, po.billing_platform AS observation_platform,
         rp.billing_platform AS current_price_platform, rp.price_type,
         NULL::numeric AS stored_us_base_price, NULL::numeric AS expected_us_base_price,
         NULL::uuid AS us_reference_price_id
  FROM linked_observations po
  JOIN region_prices rp ON rp.id = po.linked_price_id
  WHERE po.billing_platform <> rp.billing_platform

  UNION ALL

  SELECT 'published_us_base_mismatch', rp.product_id, rp.plan_id, rp.country_id, rp.id,
         NULL::uuid, NULL::timestamptz, NULL::billing_platform, rp.billing_platform, rp.price_type,
         rp.us_base_price, us.price_usd, us.id
  FROM region_prices rp
  LEFT JOIN published_us_prices us
    ON us.plan_id = rp.plan_id
   AND us.billing_platform = rp.billing_platform
   AND us.price_type = rp.price_type
  WHERE rp.status = 'published' AND rp.us_base_price IS DISTINCT FROM us.price_usd
)
SELECT checks.check_name, COUNT(f.region_price_id) OVER (PARTITION BY checks.check_name) AS matching_records,
       product.slug AS product_slug, plan.slug AS plan_slug, country.code AS country_code,
       f.region_price_id, f.observation_id, f.observed_at, f.observation_platform,
       f.current_price_platform, f.price_type, f.stored_us_base_price,
       f.expected_us_base_price, f.us_reference_price_id
FROM (VALUES ('approved_platform_mismatch'), ('published_us_base_mismatch')) AS checks(check_name)
LEFT JOIN findings f ON f.check_name = checks.check_name
LEFT JOIN products product ON product.id = f.product_id
LEFT JOIN plans plan ON plan.id = f.plan_id
LEFT JOIN countries country ON country.id = f.country_id
ORDER BY checks.check_name, product.slug, plan.slug, country.code, f.current_price_platform,
         f.price_type, f.region_price_id, f.observation_id;
