-- Run in the isolated collector test database after the real US write and replay.
-- No mocked review functions. The extra samples and control product are rolled back.
BEGIN;

CREATE FUNCTION pg_temp.expect(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %', label; END IF;
  RAISE NOTICE 'PASS: %', label;
END $$;

CREATE TEMP VIEW kimi_samples AS
SELECT o.*, pl.slug, pl.billing_cycle, pl.status AS plan_status, c.code
FROM price_observations o
JOIN plans pl ON pl.id = o.plan_id AND pl.product_id = o.product_id
JOIN products p ON p.id = pl.product_id
JOIN countries c ON c.id = o.country_id
WHERE p.slug = 'kimi' AND pl.slug IN ('ios-plus', 'ios-plus-yearly');

SELECT pg_temp.expect((SELECT count(*) = 2 AND count(DISTINCT plan_id) = 2 AND count(*) FILTER (WHERE
  code = 'US' AND billing_platform = 'ios' AND currency = 'USD' AND plan_status = 'review'
  AND status = 'ignored' AND raw_payload @> '{"auto_review_reason_code":"kimi_publication_hold",
    "publication_eligible":false,"purchase_eligibility":"unknown"}'
) = 2 FROM kimi_samples), 'one held collector observation per US Plus plan after replay');

-- Two more held samples for each plan, at distinct times. Even clean, high-confidence
-- prices may not be promoted by an unrelated job's global review.
INSERT INTO price_observations(product_id, plan_id, country_id, source_level, raw_price, currency,
  converted_usd, billing_platform, price_type, confidence_score, observed_at, raw_payload, status)
SELECT product_id, plan_id, country_id, 'A', raw_price, currency, converted_usd, billing_platform,
  price_type, 95, now() - make_interval(hours => age), raw_payload, status
FROM kimi_samples CROSS JOIN unnest(ARRAY[12, 24]) age;

-- Matching plan slugs on another product must still pass normal review.
INSERT INTO products(slug, name, category) VALUES ('kimi-hold-control', 'Review control', 'ai');
INSERT INTO plans(product_id, slug, name, billing_cycle, status)
SELECT DISTINCT p.id, s.slug, s.slug, s.billing_cycle, 'review'::publish_status
FROM products p CROSS JOIN kimi_samples s WHERE p.slug = 'kimi-hold-control';
INSERT INTO price_observations(product_id, plan_id, country_id, source_level, raw_price, currency,
  converted_usd, billing_platform, price_type, confidence_score, observed_at, status)
SELECT p.id, pl.id, s.country_id, 'A', s.raw_price, s.currency, s.converted_usd, s.billing_platform,
  s.price_type, 95, now() - (row_number() OVER (PARTITION BY pl.id ORDER BY s.id)) * interval '12 hours', 'pending'
FROM products p JOIN plans pl ON pl.product_id = p.id
JOIN kimi_samples s ON s.slug = pl.slug WHERE p.slug = 'kimi-hold-control';

SELECT refresh_matching_app_store_prices();
CREATE TEMP TABLE first_review AS SELECT * FROM run_app_store_stability_auto_review(false, 3, 80, 14);
SELECT pg_temp.expect((SELECT count(*) = 2 AND bool_and(decision = 'auto_approve' AND observation_count = 3)
  FROM first_review WHERE product_slug = 'kimi-hold-control') AND
  (SELECT count(*) = 2 FROM region_prices rp JOIN products p ON p.id = rp.product_id
   WHERE p.slug = 'kimi-hold-control' AND rp.status = 'published'),
  'global review publishes both control plans on three matching samples');
SELECT pg_temp.expect(NOT EXISTS (
  SELECT 1 FROM first_review WHERE product_slug = 'kimi' AND plan_slug IN ('ios-plus', 'ios-plus-yearly')
), 'neither held plan entered global App Store review');

SELECT pg_temp.expect(NOT EXISTS (
  SELECT 1 FROM run_app_store_stability_auto_review(false, 3, 80, 14)
  WHERE product_slug = 'kimi' AND plan_slug IN ('ios-plus', 'ios-plus-yearly')
), 'subsequent global review still excludes both plans');
SELECT pg_temp.expect(NOT EXISTS (
  SELECT 1 FROM run_price_auto_review(false)
  WHERE product_slug = 'kimi' AND plan_slug IN ('ios-plus', 'ios-plus-yearly')
), 'multi-source review cannot promote held evidence');

DO $$
DECLARE sample_id uuid;
BEGIN
  FOR sample_id IN SELECT id FROM kimi_samples LOOP
    BEGIN
      PERFORM approve_price_observation(sample_id);
      RAISE EXCEPTION 'FAIL: manual approval accepted held evidence';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE '%is not pending, current status: ignored' THEN RAISE; END IF;
    END;
  END LOOP;
  RAISE NOTICE 'PASS: manual approval rejects all held observations';
END $$;

-- Exercise the ranked-sample filter too: a single unrelated pending sample in the
-- same group must not be able to borrow held observations to reach a quorum.
INSERT INTO price_observations(product_id, plan_id, country_id, source_level, raw_price, currency,
  converted_usd, billing_platform, price_type, confidence_score, observed_at, status)
SELECT DISTINCT product_id, plan_id, country_id, 'A'::source_level, raw_price, currency,
  converted_usd, billing_platform, price_type, 95, now(), 'pending'::observation_status
FROM kimi_samples;
SELECT pg_temp.expect((SELECT count(*) = 2 AND bool_and(
  observation_count = 1 AND reason_code = 'waiting_for_more_app_store_samples'
) FROM run_app_store_stability_auto_review(false, 3, 80, 14)
  WHERE product_slug = 'kimi' AND plan_slug IN ('ios-plus', 'ios-plus-yearly')),
  'held evidence never contributes to stable sample counts');
SELECT pg_temp.expect((SELECT count(*) FILTER (WHERE status = 'ignored') = 6
  AND bool_and(plan_status = 'review') FROM kimi_samples)
  AND NOT EXISTS (SELECT 1 FROM region_prices WHERE plan_id IN (SELECT plan_id FROM kimi_samples)),
  'all six held samples remain isolated, both plans stay in review and no price is created');

ROLLBACK;
