-- Run against an isolated migrated PostgreSQL database with ON_ERROR_STOP=1.
BEGIN;

CREATE FUNCTION pg_temp.expect(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'FAIL: %', label; END IF;
  RAISE NOTICE 'PASS: %', label;
END $$;

INSERT INTO countries (code, name_en, name_zh, currency)
SELECT code, code, code, currency FROM (VALUES
  ('AE','AED'), ('GB','GBP'), ('US','USD'), ('AT','EUR'), ('BE','EUR'), ('CA','CAD'),
  ('DE','EUR'), ('FR','EUR'), ('ES','EUR'), ('IT','EUR'), ('NL','EUR')
) c(code, currency) ON CONFLICT (code) DO NOTHING;

CREATE FUNCTION pg_temp.new_plan(product_slug text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE product_id uuid; plan_id uuid;
BEGIN
  INSERT INTO products(slug, name, category) VALUES(product_slug, product_slug, 'ai') RETURNING id INTO product_id;
  INSERT INTO plans(product_id, slug, name, sort_order) VALUES(product_id, 'standard', 'Standard', 20)
  RETURNING id INTO plan_id;
  RETURN plan_id;
END $$;

CREATE FUNCTION pg_temp.sample(
  plan uuid, market text, platform billing_platform, amount numeric, iso text, usd numeric,
  age interval, payload jsonb DEFAULT '{}', anomaly boolean DEFAULT false,
  confidence integer DEFAULT 90, kind price_type DEFAULT 'list_price',
  state observation_status DEFAULT 'pending'
) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO price_observations(product_id, plan_id, country_id, source_level, raw_price, currency,
    converted_usd, billing_platform, confidence_score, observed_at, raw_payload, anomaly_flag, price_type, status)
  SELECT p.product_id, p.id, c.id, 'A', amount, iso, usd, platform, confidence, now() - age,
         payload, anomaly, kind, state
  FROM plans p CROSS JOIN countries c WHERE p.id = plan AND c.code = market RETURNING id
$$;

CREATE TEMP TABLE platform_fixture AS SELECT pg_temp.new_plan('b1-platform-example') AS plan;
CREATE TEMP VIEW fixture_prices AS
  SELECT c.code, r.* FROM region_prices r JOIN countries c ON c.id = r.country_id
  JOIN platform_fixture f ON f.plan = r.plan_id;

-- The Web baseline exists before the first iOS US price.
SELECT approve_price_observation(pg_temp.sample(plan,'US','web',50,'USD',50,'3 days')) FROM platform_fixture;
SELECT approve_price_observation(pg_temp.sample(plan,'GB','web',19.99,'GBP',25,'3 days')) FROM platform_fixture;
CREATE TEMP TABLE pending_web AS
  SELECT pg_temp.sample(plan,'GB','web',19.99,'GBP',25,'2 days') AS id FROM platform_fixture;

-- Checking the null case separately also detects borrowing the Web baseline before the US backfill.
SELECT approve_price_observation(pg_temp.sample(plan,'CA','ios',16,'CAD',12,'3 days')) FROM platform_fixture;
SELECT pg_temp.expect((SELECT us_base_price IS NULL AND diff_vs_us_percent IS NULL FROM fixture_prices
  WHERE code='CA' AND billing_platform='ios'), 'no iOS US price leaves both basis fields null');

-- Both records must remain outside a US basis refresh, even though their platform and price type match.
INSERT INTO plans(product_id,slug,name)
SELECT p.product_id,'other','Other' FROM platform_fixture f JOIN plans p ON p.id=f.plan;
CREATE TEMP TABLE untouched_prices AS
WITH inserted AS (
  INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,billing_platform,status)
  SELECT p.product_id,p.id,c.id,17,'EUR',18,'ios',CASE WHEN p.id=f.plan THEN 'draft' ELSE 'published' END::publish_status
  FROM platform_fixture f JOIN plans main ON main.id=f.plan JOIN plans p ON main.product_id=p.product_id
  CROSS JOIN countries c WHERE c.code='AT' RETURNING id
) SELECT id FROM inserted;

-- This price shares the platform and plan but has a different price type from the US list price.
SELECT approve_price_observation(pg_temp.sample(plan,'GB','ios',7,'GBP',9,'3 days',
  '{}',false,90,'promo_price')) FROM platform_fixture;

SELECT pg_temp.sample(plan, market, 'ios', amount, iso, usd, make_interval(hours=>age_hours))
FROM platform_fixture CROSS JOIN (VALUES ('AE',48,'AED',12), ('GB',14.99,'GBP',18), ('US',20,'USD',20))
  prices(market,amount,iso,usd) CROSS JOIN unnest(ARRAY[1,13,25]) age_hours;

-- Exercise each hard gate with a historical anomaly and two matching, clean, newer samples.
CREATE TEMP TABLE cases (
  slug text PRIMARY KEY, text_source text NOT NULL, price_text text NOT NULL, iso text NOT NULL,
  expected_reason text NOT NULL, recover boolean NOT NULL DEFAULT true
);
INSERT INTO cases (slug,text_source,price_text,iso,expected_reason) VALUES
  ('b1-clean','flat','£14.99','GBP','app_store_clean_pair_after_rule_fix'),
  ('b1-stale','flat','£14.99','GBP','app_store_samples_too_old'),
  ('b1-confidence','flat','£14.99','GBP','low_confidence'),
  ('b1-local-dollar','flat','£14.99','USD','app_store_local_dollar_parsed_as_usd'),
  ('b1-floor','flat','£14.99','GBP','app_store_price_suspiciously_low'),
  ('b1-outlier','flat','£14.99','GBP','app_store_global_price_outlier'),
  ('b1-order','flat','£14.99','GBP','app_store_plan_order_conflict');

-- Both producer layouts and all explicit USD spellings. A mismatched currency must still be rejected.
INSERT INTO cases
SELECT format('b1-%s-%s-%s', src, token_id, scenario), src, token || '19.99', iso, reason, recovery
FROM (VALUES ('snapshot'),('flat')) runtime(src)
CROSS JOIN (VALUES ('code','USD '),('symbol','US$'),('spaced','US $')) tokens(token_id,token)
CROSS JOIN (VALUES ('allow','USD','app_store_three_sample_consensus',false),
                   ('deny','GBP','app_store_currency_mismatch',true)) scenarios(scenario,iso,reason,recovery);

DO $$
DECLARE scenario record; plan uuid; sibling uuid; seq integer; payload jsonb;
BEGIN
  FOR scenario IN SELECT * FROM cases LOOP
    plan := pg_temp.new_plan(scenario.slug);
    payload := CASE WHEN scenario.text_source = 'snapshot'
      THEN jsonb_build_object('raw_snapshot', jsonb_build_object('originalObservedPriceText', scenario.price_text))
      ELSE jsonb_build_object('observed_price_text', scenario.price_text) END;
    FOR seq IN 1..3 LOOP
      PERFORM pg_temp.sample(plan,'GB','ios',
        CASE WHEN scenario.price_text='£14.99' THEN 14.99 ELSE 19.99 END, scenario.iso,
        CASE WHEN scenario.slug='b1-floor' AND seq=3 THEN 0.5
             WHEN scenario.slug='b1-local-dollar' THEN 14.99 ELSE 19.99 END,
        CASE WHEN scenario.slug='b1-stale' AND seq=3 THEN interval '15 days'
             ELSE make_interval(hours=>1+(seq-1)*12) END,
        payload, scenario.recover AND seq=3, CASE WHEN scenario.slug='b1-confidence' AND seq=3 THEN 79 ELSE 90 END);
    END LOOP;
    IF scenario.slug='b1-outlier' THEN
      PERFORM pg_temp.sample(plan, market, 'ios',4,'EUR',4,'2 days','{}',false,90,'list_price','approved')
      FROM unnest(ARRAY['AT','BE','CA','DE','FR','ES','IT','NL']) market;
    ELSIF scenario.slug='b1-order' THEN
      INSERT INTO plans(product_id, slug, name, sort_order)
      SELECT product_id, 'basic', 'Basic', 10 FROM plans WHERE id=plan RETURNING id INTO sibling;
      PERFORM pg_temp.sample(sibling,'GB','ios',50,'GBP',50,'2 days','{}',false,90,'list_price','approved');
    END IF;
  END LOOP;
END $$;

CREATE TEMP TABLE decisions AS SELECT * FROM run_app_store_stability_auto_review(false,3,80,14);
SELECT pg_temp.expect((SELECT count(*)=3 AND bool_and(decision='auto_approve') FROM decisions
  WHERE product_slug='b1-platform-example'), 'cold start approves AE, GB and US in one review run');
SELECT pg_temp.expect((SELECT count(*)=3 AND bool_and(p.us_base_price=20 AND p.diff_vs_us_percent=expected.diff)
  FROM (VALUES ('AE',-40),('GB',-10),('US',0)) expected(code,diff) JOIN fixture_prices p USING(code)
  WHERE p.billing_platform='ios' AND p.price_type='list_price'
    AND p.us_base_price IS NOT NULL AND p.diff_vs_us_percent IS NOT NULL),
  'same-batch non-US list prices receive the iOS US basis and correct percentage');
SELECT pg_temp.expect((SELECT local_price=14.99 AND currency='GBP' AND status='published' FROM fixture_prices
  WHERE code='GB' AND billing_platform='ios' AND price_type='list_price'), 'iOS list price is published separately');
SELECT pg_temp.expect((SELECT local_price=19.99 AND currency='GBP' AND us_base_price=50 AND diff_vs_us_percent=-50
  FROM fixture_prices WHERE code='GB' AND billing_platform='web'), 'Web price and Web US basis survive iOS review');
SELECT pg_temp.expect((SELECT us_base_price IS NULL AND diff_vs_us_percent IS NULL FROM fixture_prices
  WHERE price_type='promo_price'), 'US list price backfill leaves the promo price basis alone');
SELECT pg_temp.expect((SELECT count(*)=2 AND bool_and(r.us_base_price IS NULL AND r.diff_vs_us_percent IS NULL)
  FROM untouched_prices u JOIN region_prices r ON r.id=u.id), 'US basis refresh excludes draft prices and other plans');
SELECT pg_temp.expect((SELECT o.status='pending' AND o.raw_payload='{}'::jsonb FROM price_observations o
  JOIN pending_web w ON w.id=o.id), 'same-price Web observation 24h newer than publication stays pending');

-- No Web row exists in AE. The manual admin entry point must create one alongside the iOS price.
SELECT approve_price_observation(pg_temp.sample(plan,'AE','web',111,'AED',30,'1 hour')) FROM platform_fixture;
SELECT pg_temp.expect((SELECT local_price=111 AND us_base_price=50 AND diff_vs_us_percent=-40
  FROM fixture_prices WHERE code='AE' AND billing_platform='web'), 'manual Web approval uses the Web US price');
SELECT pg_temp.expect((SELECT local_price=48 AND us_base_price=20 AND diff_vs_us_percent=-40
  FROM fixture_prices WHERE code='AE' AND billing_platform='ios'), 'manual Web approval preserves the iOS row');

SELECT pg_temp.expect(d.reason_code=c.expected_reason AND d.decision=CASE
  WHEN c.expected_reason IN ('app_store_three_sample_consensus','app_store_clean_pair_after_rule_fix')
    THEN 'auto_approve' ELSE 'manual_review' END, c.slug || ' decision and reason')
FROM cases c LEFT JOIN decisions d ON d.product_slug=c.slug AND d.country_code='GB' AND d.plan_slug='standard';

SELECT pg_temp.expect(NOT EXISTS(
  SELECT 1 FROM cases c JOIN products product ON product.slug=c.slug
  JOIN region_prices price ON price.product_id=product.id
  WHERE c.expected_reason NOT IN ('app_store_three_sample_consensus','app_store_clean_pair_after_rule_fix')
), 'no blocked recovery creates a formal price');
SELECT pg_temp.expect((SELECT count(*) FILTER (WHERE o.status='approved')=1 AND
  count(*) FILTER (WHERE o.anomaly_flag AND o.status='ignored')=1
  FROM price_observations o JOIN products p ON p.id=o.product_id WHERE p.slug='b1-clean'),
  'valid recovery promotes one clean sample and ignores the historical anomaly');
ROLLBACK;
