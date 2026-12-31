-- Align both App Store collectors with the existing identity quarantine.
-- No business data writes. Keep the serialized reconciliation from 058.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION recurring_app_store_identity_ambiguities(p_product_slug TEXT DEFAULT NULL)
RETURNS TABLE(region_price_id UUID, product_slug TEXT, plan_slug TEXT, country_code TEXT,
              observation_ids UUID[], oldest_at TIMESTAMPTZ, newest_at TIMESTAMPTZ)
LANGUAGE sql STABLE AS $function$
SELECT price.id AS region_price_id, product.slug AS product_slug, plan.slug AS plan_slug,
       country.code AS country_code, evidence.observation_ids,
       evidence.oldest_at, evidence.newest_at
FROM region_prices price
JOIN products product ON product.id=price.product_id
JOIN plans plan ON plan.id=price.plan_id
JOIN countries country ON country.id=price.country_id
JOIN LATERAL (
  SELECT COUNT(*) AS samples,
         -- Classify AFTER choosing the last three events: a clean or unrelated
         -- anomaly interrupts the sequence. SQL NULL must also count as false.
         BOOL_AND((sample.anomaly_flag AND CASE
           WHEN sample.raw_payload ? 'app_store_identity_signal' THEN
             sample.source_type='app_store' AND
             sample.collector IN ('collect-app-store-prices.mjs', 'collect-app-store-prices.ps1',
                                  'collect-app-store-prices.ps1/render-app-store-prices.mjs') AND
             sample.raw_payload->>'app_store_identity_signal'='same_page_price_ambiguity'
           -- Older captures may lack payload metadata. Match whole collector
           -- sentences, never arbitrary occurrences of "ambiguous" or "prices".
           WHEN sample.anomaly_reason ~ '(^|[.] )Multiple App Store prices matched this plan without a clear consensus[.]( |$)' THEN
             sample.collector IS NULL OR sample.collector IN ('collect-app-store-prices.ps1',
                                                              'collect-app-store-prices.ps1/render-app-store-prices.mjs')
           WHEN sample.anomaly_reason ~ '^Ambiguous App Store prices: different prices have tied counts for this plan on the same page[.]( |$)' THEN
             sample.source_type='app_store' AND (sample.collector IS NULL OR sample.collector='collect-app-store-prices.mjs')
           ELSE FALSE
         END) IS TRUE) AS all_ambiguous,
         MIN(sample.observed_at) AS oldest_at, MAX(sample.observed_at) AS newest_at,
         ARRAY_AGG(sample.id ORDER BY sample.observed_at DESC) AS observation_ids
  FROM (
    SELECT DISTINCT ON (observation.observed_at) observation.id, observation.observed_at,
           observation.anomaly_flag, observation.anomaly_reason, source.type AS source_type,
           observation.raw_payload, observation.raw_payload->>'collector' AS collector
    FROM price_observations observation
    LEFT JOIN price_sources source ON source.id=observation.source_id
    WHERE observation.product_id=price.product_id AND observation.plan_id=price.plan_id
      AND observation.country_id=price.country_id AND observation.billing_platform=price.billing_platform
      AND observation.price_type=price.price_type
      AND observation.status IN ('pending','approved','ignored')
      AND (observation.source_level='A' OR source.type='app_store')
      AND observation.observed_at>COALESCE(price.last_checked_at,price.created_at)
      AND observation.observed_at>=NOW()-INTERVAL '14 days' AND observation.observed_at<=NOW()
    ORDER BY observation.observed_at DESC, observation.created_at DESC, observation.id DESC
    LIMIT 3
  ) sample
) evidence ON TRUE
WHERE (p_product_slug IS NULL OR product.slug=p_product_slug) AND price.status='published' AND price.billing_platform='ios'
  AND evidence.samples=3 AND evidence.all_ambiguous
  AND evidence.newest_at-evidence.oldest_at>=INTERVAL '24 hours';
$function$;

COMMIT;
