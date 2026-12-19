-- Run with psql -X -v ON_ERROR_STOP=1 -v batch=... -v phase=... -v db=... -v login=... -v mode=first|online|relist -v owner=... -v approval=...
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SET LOCAL search_path=pg_catalog,public,pg_temp;
SELECT 1 / ((current_database()=:'db' AND current_user=:'login' AND current_user=session_user AND EXISTS (SELECT FROM admin_users WHERE id=:'owner' AND status='active' AND role='owner')
  AND current_setting('transaction_read_only')='on')::int) AS target_ok;
WITH args AS (
 SELECT :'mode' AS mode, :'phase' AS phase
), expected AS (
 SELECT mode,phase,
 CASE WHEN phase='init' THEN 0 ELSE 40 END AS n,
 CASE WHEN phase IN ('published','rest','hidden') THEN 40 WHEN phase='us' AND mode<>'online' THEN 1 ELSE 0 END AS k,
 (phase='published' OR (mode='online' AND phase<>'hidden')) AS visible, phase='hidden' AS archived,
 (mode='first')::int + (phase<>'init')::int + (phase NOT IN ('init','stage'))::int +
 (mode='online' AND phase IN ('us','rest','published','hidden'))::int +
 (phase IN ('published','hidden') OR (mode='online' AND phase='rest'))::int + (phase='hidden')::int AS product_audits
 FROM args WHERE mode IN ('first','online','relist','recover') AND phase IN ('init','stage','inspect','us','rest','published','hidden')
 AND (phase<>'init' OR mode='first')
), target AS (
 SELECT p.id AS pid,pl.id AS plan,p.status product_state,pl.status plan_state
 FROM products p JOIN plans pl ON pl.product_id=p.id
 WHERE p.slug='shadowrocket' AND p.category='software' AND p.name='Shadowrocket'
 AND p.provider='Shadow Launch Technology Limited'
 AND p.official_url='https://apps.apple.com/us/app/shadowrocket/id932747118'
 AND pl.slug='shadowrocket-one-time' AND pl.billing_cycle='one_time' AND pl.sort_order=0
 AND (SELECT count(*) FROM plans WHERE product_id=p.id)=1
), codes AS (
 SELECT unnest(string_to_array('US CA MX BR AR CL CO GB DE FR ES IT NL SE NO DK CH PL TR JP KR TW SG MY TH ID PH VN IN PK AU NZ AE SA IL ZA EG NG KE HK',' ')) code
), obs AS (
 SELECT o.*, c.code FROM price_observations o JOIN target t ON o.product_id=t.pid OR o.plan_id=t.plan
 LEFT JOIN countries c ON c.id=o.country_id WHERE o.raw_payload->>'batch_id'=:'batch'
), prices AS (
 SELECT r.*, c.code FROM region_prices r JOIN target t ON r.product_id=t.pid OR r.plan_id=t.plan
 LEFT JOIN countries c ON c.id=r.country_id
), audit AS (
 SELECT a.* FROM audit_logs a WHERE a.new_value->>'batch'=:'batch' AND (
 (a.target_type='product' AND a.target_id IN (SELECT pid FROM target)
   AND a.action IN ('init_shadowrocket','stage_shadowrocket','inspect_shadowrocket','authorize_us_shadowrocket','publish_shadowrocket','refresh_shadowrocket','hide_shadowrocket'))
 OR (a.target_type='price_observation' AND a.action='approve_price_observation' AND a.target_id IN (SELECT id FROM obs)))
), valid AS (
 SELECT o.id,o.code,o.status FROM obs o JOIN target t ON o.product_id=t.pid AND o.plan_id=t.plan
 JOIN price_sources s ON s.id=o.source_id
 WHERE o.billing_platform='ios' AND o.price_type='list_price' AND o.anomaly_flag
 AND o.source_level='A' AND s.source_key='apple-app-store' AND s.source_level='A' AND s.type='app_store'
 AND s.status='active' AND o.confidence_score=88 AND o.status IN ('pending','approved')
 AND o.raw_payload->>'batch_id'=:'batch' AND o.raw_payload->'review_only'='true'::jsonb
 AND o.raw_payload#>>'{raw_snapshot,appId}'='932747118' AND o.raw_payload#>>'{raw_snapshot,developerId}'='687237009'
 AND o.raw_payload#>>'{raw_snapshot,contentHash}' ~ '^[0-9a-f]{64}$'
 AND o.source_url='https://apps.apple.com/'||lower(o.code)||'/app/shadowrocket/id932747118'
 AND o.converted_usd BETWEEN 2.50 AND 4.50 AND o.raw_price>0 AND (o.raw_payload->>'fx_rate')::numeric>0
 AND o.parser_version='shadowrocket-app-offer-v1' AND o.currency=CASE WHEN o.code IN ('US','AR','KE') THEN 'USD'
   WHEN o.code='HK' THEN 'HKD' ELSE (SELECT currency FROM countries WHERE code=o.code) END
 AND EXISTS(SELECT FROM audit a WHERE a.action='stage_shadowrocket' AND
   (o.raw_payload->>'fx_fetched_at')::timestamptz BETWEEN a.created_at-interval '18 hours' AND a.created_at)
), promoted AS (
 SELECT r.code,r.id,a.created_at FROM prices r JOIN obs o ON o.raw_payload->>'promoted_region_price_id'=r.id::text
 JOIN audit a ON a.action='approve_price_observation' AND a.target_id=o.id
 JOIN audit st ON st.action='stage_shadowrocket'
 JOIN prices us ON us.code='US' CROSS JOIN expected e
 WHERE r.product_id=o.product_id AND r.plan_id=o.plan_id AND r.country_id=o.country_id
 AND r.billing_platform='ios' AND r.price_type='list_price' AND r.primary_source_id=o.source_id
 AND r.data_quality='verified' AND r.status::text=CASE WHEN e.archived THEN 'review' ELSE 'published' END
 AND r.last_checked_at=o.observed_at AND r.local_price=o.raw_price AND r.currency=o.currency
 AND r.price_usd=o.converted_usd AND r.us_base_price=us.price_usd
 AND r.diff_vs_us_percent=round((r.price_usd-us.price_usd)*100/us.price_usd,2)
 AND o.status='approved' AND a.actor_id=st.actor_id AND a.new_value->>'approvalId'=:'approval'
 AND a.new_value->>'country'=r.code AND a.new_value->>'status'='approved'
 AND a.new_value->>'promotedRegionPriceId'=r.id::text AND a.new_value->>'digest'=st.new_value->>'digest'
 AND a.new_value->>'contentHash'=o.raw_payload#>>'{raw_snapshot,contentHash}'
), stats AS (
 SELECT e.*, t.product_state,t.plan_state,
 (SELECT count(*) FROM seo_meta WHERE product_id=t.pid AND locale IN ('zh','en') AND plan_id IS NULL
   AND canonical_url='/'||locale::text||'/software-pricing/shadowrocket'
   AND status::text=CASE WHEN visible THEN 'published' ELSE 'review' END) seo_rows,
 (SELECT count(*) FROM collector_jobs WHERE product_id=t.pid OR job_config->>'app_store_id'='932747118') jobs,
 (SELECT count(*) FROM obs) observations, (SELECT count(*) FROM valid) verified_input,
 (SELECT count(*) FROM valid WHERE status='pending') pending,
 (SELECT count(*) FROM valid WHERE status='approved') approved,
 (SELECT count(*) FROM prices) retained,(SELECT count(*) FROM promoted) matched,
 (SELECT count(*) FROM audit) audit_rows,
 (SELECT count(*) FROM audit a WHERE a.actor_id=:'owner' AND length(trim(a.note))>0 AND length(trim(a.new_value->>'dbUser'))>0
   AND (a.action='init_shadowrocket' OR (a.new_value->>'digest' ~ '^[a-f0-9]{64}$'
    AND a.new_value->>'digest'=(SELECT new_value->>'digest' FROM audit WHERE action='stage_shadowrocket')))
   AND CASE WHEN a.action IN ('stage_shadowrocket','inspect_shadowrocket','init_shadowrocket') THEN true
    WHEN a.action='hide_shadowrocket' THEN a.new_value->>'approvalId' ~ '^APR-[A-Z0-9][A-Z0-9-]{3,63}$'
    ELSE a.new_value->>'approvalId'=:'approval' END) bound_audits,
 (SELECT count(*) FROM audit WHERE action='inspect_shadowrocket' AND new_value->>'count'='40') inspected,
 (SELECT count(*) FROM audit WHERE action='authorize_us_shadowrocket' AND new_value->>'observationId'=(SELECT id::text FROM obs WHERE code='US')) us_intent,
 (SELECT count(*) FROM audit WHERE action=CASE WHEN mode='online' THEN 'refresh_shadowrocket' ELSE 'publish_shadowrocket' END) released,
 (SELECT count(*) FROM price_observations WHERE product_id=t.pid AND status='pending' AND raw_payload->>'batch_id' IS DISTINCT FROM :'batch') other_pending,
 (SELECT count(*) FROM prices r JOIN price_observations o ON o.raw_payload->>'promoted_region_price_id'=r.id::text
   AND o.status='approved' AND o.observed_at=r.last_checked_at AND o.product_id=r.product_id AND o.plan_id=r.plan_id
   AND o.country_id=r.country_id AND o.converted_usd=r.price_usd AND o.raw_price=r.local_price AND o.currency=r.currency
   WHERE o.raw_payload->>'batch_id'<>:'batch') old_prices,
 (SELECT count(*) FROM prices WHERE status='published') published_prices,
 (SELECT count(*) FROM codes WHERE code NOT IN (SELECT code FROM valid)) missing,
 (SELECT count(*) FROM valid WHERE code NOT IN (SELECT code FROM codes)) extra,
 (SELECT count(DISTINCT code) FROM valid) unique_codes,
 (SELECT count(*) FROM promoted WHERE code='US' AND created_at=(SELECT min(created_at) FROM promoted)) us_first,
 (SELECT count(*) FROM prices WHERE code='HK' AND currency='HKD') hk
 FROM expected e CROSS JOIN target t
)
SELECT *, 1 / COALESCE((product_state::text=CASE WHEN visible THEN 'published' ELSE 'draft' END
 AND plan_state::text=CASE WHEN visible THEN 'published' ELSE 'review' END
 AND seo_rows=2 AND jobs=0 AND observations=n AND verified_input=n AND unique_codes=n
 AND missing=40-n AND extra=0 AND approved=k AND pending=n-k AND matched=k
 AND CASE WHEN mode='recover' THEN retained IN (0,1,40) AND retained>=k ELSE retained=CASE WHEN mode='first' THEN k ELSE 40 END END AND old_prices=retained-k
 AND published_prices=CASE WHEN archived THEN 0 WHEN mode='online' THEN 40 ELSE k END
 AND other_pending=0 AND audit_rows=product_audits+k AND bound_audits=audit_rows
 AND inspected=(phase NOT IN ('init','stage'))::int
 AND us_intent=(mode='online' AND phase IN ('us','rest','published','hidden'))::int
 AND released=(phase IN ('published','hidden') OR (mode='online' AND phase='rest'))::int
 AND us_first=CASE WHEN k>0 THEN 1 ELSE 0 END AND hk=CASE WHEN retained=40 THEN 1 ELSE 0 END)::int,0) AS reconciled
FROM (SELECT (SELECT count(*) FROM stats) AS cardinality) n LEFT JOIN stats s ON true;
COMMIT;
