-- Run in an isolated test schema. The node test checks these results before
-- and after the migration, including the exact timestamps and amounts.
BEGIN;
INSERT INTO countries (code, name_en, name_zh, currency)
SELECT code, code, code, CASE code WHEN 'GB' THEN 'GBP' ELSE 'EUR' END
FROM unnest(ARRAY['GB','AT','BE','DE','ES','FR','IT','NL','PT']) code;

CREATE TEMP TABLE examples (slug text PRIMARY KEY, usd numeric[]);
INSERT INTO examples VALUES
  ('reverse',    ARRAY[11, 10, 10.5]),
  ('mixed',      ARRAY[11, 10, 10.5]),
  ('created',    ARRAY[11, 10, 10.5]),
  ('uuid',       ARRAY[11, 10, 10.5]),
  ('peer-mixed', ARRAY[34.8, 35.01, 34.99]),
  ('peer-high',  ARRAY[34.8, 34.9, 35.01]),
  ('peer-edge',  ARRAY[34.8, 34.9, 35]),
  ('peer-low',   ARRAY[1.99, 2.01, 2.02]),
  ('order-high', ARRAY[12.4, 12.5, 12.51]),
  ('order-edge', ARRAY[12.4, 12.5, 12.5]),
  ('order-low',  ARRAY[7.49, 7.5, 7.51]);

INSERT INTO products (slug, name, category) SELECT slug, slug, 'ai' FROM examples;
INSERT INTO plans (product_id, slug, name, sort_order)
SELECT id, 'standard', 'Standard', 20 FROM products;
INSERT INTO plans (product_id, slug, name, sort_order)
SELECT id, 'sibling', 'Sibling', CASE WHEN slug='order-low' THEN 10 ELSE 30 END
FROM products WHERE slug LIKE 'order-%';

-- n=3 is newest, but appears first in the heap and normally has the
-- smallest UUID. Break observed_at ties with created_at, then UUID.
INSERT INTO price_observations (
  id, product_id, plan_id, country_id, source_level, raw_price, currency,
  converted_usd, billing_platform, confidence_score, observed_at, created_at,
  status, raw_payload, parser_version
)
SELECT ((CASE WHEN e.slug='uuid' THEN n ELSE 4-n END)::text || substr(md5(e.slug),2))::uuid,
  p.id, pl.id, c.id, 'A', 9, 'GBP', e.usd[n], 'ios', 80+n,
  now() - make_interval(days => CASE WHEN e.slug IN ('created','uuid') THEN 1 ELSE 4-n END),
  now() - make_interval(hours => CASE WHEN e.slug='created' THEN 4-n
                                      WHEN e.slug='uuid' THEN 1 ELSE n END),
  CASE WHEN (e.slug='mixed' AND n=2) OR (e.slug='peer-mixed' AND n=3) THEN 'approved' ELSE 'pending' END::observation_status,
  jsonb_build_object('sample',n), 'collector-' || n
FROM examples e JOIN products p ON p.slug=e.slug JOIN plans pl ON pl.product_id=p.id
CROSS JOIN countries c CROSS JOIN generate_series(1,3) n
WHERE pl.slug='standard' AND c.code='GB'
ORDER BY e.slug,n DESC;

-- Exact upper and lower bounds from 065. The local price is stable but
-- conversion moves across the boundary in just one observation.
INSERT INTO price_observations (
  product_id, plan_id, country_id, source_level, raw_price, currency,
  converted_usd, billing_platform, confidence_score, observed_at, status
)
SELECT p.id, pl.id, c.id, 'A', 10, c.currency, 10, 'ios', 90, now()-interval '1 day', 'approved'
FROM products p JOIN plans pl ON pl.product_id=p.id CROSS JOIN countries c
WHERE (p.slug LIKE 'peer-%' AND c.code<>'GB') OR (pl.slug='sibling' AND c.code='GB');

CREATE TEMP TABLE dry_run AS SELECT * FROM run_app_store_stability_auto_review(TRUE,3,80,14);
SELECT jsonb_build_object('dry',auto_approved_count,'manual',manual_review_count,
  'writes',(SELECT count(*) FROM region_prices),
  'pending',(SELECT count(*) FROM price_observations WHERE status='pending'))
FROM price_auto_review_runs WHERE id=(SELECT run_id FROM dry_run LIMIT 1);

CREATE TEMP TABLE decisions AS SELECT * FROM run_app_store_stability_auto_review(FALSE,3,80,14);
SELECT jsonb_build_object('actual',auto_approved_count,'manual',manual_review_count,
  'checked',checked_groups,'status',status)
FROM price_auto_review_runs WHERE id=(SELECT run_id FROM decisions LIMIT 1);

SELECT jsonb_build_object('slug',p.slug, 'decision',d.decision, 'code',d.reason_code,
  'reason',d.reason, 'dry_agrees',d.reason_code=dr.reason_code AND d.decision=dr.decision,
  'newest',r.last_checked_at=now()-interval '1 day' AND r.price_usd=e.usd[3]
    AND r.local_price=9 AND r.currency='GBP' AND r.confidence_score=83
    AND r.source_summary='Approved observation: A level, collector-3' AND r.status='published',
  'approved', (SELECT count(*) FROM price_observations o
               WHERE o.product_id=p.id AND o.raw_payload->>'auto_review_run_id'=d.run_id::text
                 AND o.status='approved' AND o.raw_payload->>'promoted_region_price_id'=r.id::text),
  'pending', (SELECT count(*) FROM price_observations o
              WHERE o.product_id=p.id AND o.status='pending'
                AND o.raw_payload->>'auto_review_reason_code'=d.reason_code))
FROM examples e JOIN products p ON p.slug=e.slug
LEFT JOIN decisions d ON d.product_slug=p.slug LEFT JOIN dry_run dr ON dr.product_slug=p.slug
LEFT JOIN region_prices r ON r.product_id=p.id ORDER BY e.slug;

-- Reprocessing a mixture of approved and pending observations must neither
-- count the existing approval again nor mutate its audit metadata.
CREATE TEMP TABLE repeated AS SELECT * FROM run_app_store_stability_auto_review(FALSE,3,80,14);
SELECT jsonb_build_object('repeat',auto_approved_count,'manual',manual_review_count,
  'preserved',(SELECT o.status='approved' AND o.raw_payload='{"sample":2}'::jsonb
    FROM price_observations o JOIN products p ON p.id=o.product_id
    WHERE p.slug='mixed' AND o.raw_payload->>'sample'='2'))
FROM price_auto_review_runs WHERE id=(SELECT run_id FROM repeated LIMIT 1);
-- The newest observation has already been promoted. A subsequent manual
-- attempt, a recheck against a published price, and an automatic recheck
-- against a quarantined row all must preserve that evidence.
CREATE TEMP TABLE late AS
WITH added AS (
  INSERT INTO price_observations (product_id, plan_id, country_id, source_level, raw_price, currency,
    converted_usd, billing_platform, confidence_score, observed_at, raw_payload)
  SELECT r.product_id, r.plan_id, r.country_id, 'A', 9, 'GBP', 10.3, 'ios', 91,
         r.last_checked_at - interval '1 minute', '{}'
  FROM region_prices r JOIN products p ON p.id=r.product_id WHERE p.slug IN ('reverse','mixed')
  RETURNING *
)
SELECT o.id, p.slug FROM added o JOIN products p ON p.id=o.product_id;
DO $$
BEGIN
  PERFORM approve_price_observation((SELECT id FROM late WHERE slug='reverse'));
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE 'price_observation % is older than the current iOS price' THEN RAISE; END IF;
END $$;
SELECT jsonb_build_object('manual_stale_status',o.status)
FROM price_observations o JOIN late ON late.id=o.id WHERE late.slug='reverse';

UPDATE region_prices SET status='review'
WHERE product_id=(SELECT id FROM products WHERE slug='mixed');
CREATE TEMP TABLE late_run AS SELECT * FROM run_app_store_stability_auto_review(FALSE,3,80,14);
SELECT jsonb_build_object('slug',late.slug,'observation',o.status,'price',r.status,
  'preserved',r.price_usd=10.50 AND r.last_checked_at=now()-interval '1 day' AND r.confidence_score=83,
  'reason',d.reason_code,'payload',o.raw_payload->>'auto_review_reason_code')
FROM late JOIN price_observations o ON o.id=late.id JOIN region_prices r ON r.product_id=o.product_id
LEFT JOIN late_run d ON d.product_slug=late.slug ORDER BY late.slug;
-- Mix stale and fresh pending observations with the existing approval.
-- The stale sample still participates in the confidence gate. Even when
-- this gate passes, the stale sample must not be counted or republished.
INSERT INTO price_observations (product_id, plan_id, country_id, source_level, raw_price, currency,
  converted_usd, billing_platform, confidence_score, observed_at)
SELECT product_id, plan_id, country_id, 'A', 9, 'GBP', 10.7, 'ios', 92, now()-interval '12 hours'
FROM price_observations o JOIN late ON late.id=o.id WHERE late.slug='mixed';
SAVEPOINT confidence_gate;
UPDATE price_observations SET confidence_score=79 WHERE id=(SELECT id FROM late WHERE slug='mixed');
CREATE TEMP TABLE blocked AS SELECT * FROM run_app_store_stability_auto_review(FALSE,3,80,14);
SELECT jsonb_build_object('blocked',b.reason_code,'count',b.observation_count,'status',r.status,
  'approved',a.auto_approved_count)
FROM blocked b JOIN products p ON p.slug=b.product_slug JOIN region_prices r ON r.product_id=p.id
JOIN price_auto_review_runs a ON a.id=b.run_id WHERE p.slug='mixed';
ROLLBACK TO SAVEPOINT confidence_gate;

CREATE TEMP TABLE restored AS SELECT * FROM run_app_store_stability_auto_review(FALSE,3,80,14);
SELECT jsonb_build_object('recovered',d.reason_code,'count',d.observation_count,'status',r.status,
  'current',r.last_checked_at=now()-interval '12 hours' AND r.price_usd=10.70 AND r.confidence_score=92,
  'approved',a.auto_approved_count, 'late',o.status, 'run',a.status)
FROM restored d JOIN products p ON p.slug=d.product_slug JOIN region_prices r ON r.product_id=p.id
JOIN price_auto_review_runs a ON a.id=d.run_id JOIN late ON late.slug=p.slug
JOIN price_observations o ON o.id=late.id WHERE p.slug='mixed';
ROLLBACK;
