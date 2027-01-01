#!/usr/bin/env node
// Internal, read-only report. Run with --database or feed a sanitized snapshot
// on stdin with --replay. No collection, review, notification or schema writes.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aggregateUnmatchedCandidates, findPlanNameDrift } from './audit-plan-drift.mjs';
import { readFileSync } from 'node:fs';

const hour = 3_600_000;
const iso = timestamp => new Date(timestamp).toISOString();
const valid = ts => ts instanceof Date ? +ts : ts ? Date.parse(ts) : NaN;
const codes = list => [...new Set(Array.isArray(list) ? list.filter(code => /^[A-Z]{2}$/.test(code)) : [])].sort();

export function healthLimits(env) {
  function limit(key, cap) {
    const value = Number(env[key] || cap);
    if (!Number.isFinite(value) || value <= 0) throw Error('invalid_health_limit');
    return Math.min(value,cap);
  }
  const priceDays = limit('GEOSUB_MAX_PUBLISHED_PRICE_AGE_DAYS', 14);
  const iosRunDays = limit('GEOSUB_MAX_APP_STORE_PRODUCT_RUN_AGE_DAYS', 8);
  return {priceDays,iosRunDays,paidDays:Math.min(8,priceDays,iosRunDays),
    runningMinutes:limit('GEOSUB_MAX_COLLECTOR_RUNNING_MINUTES',45),
    fxHours:limit('GEOSUB_MAX_EXCHANGE_RATE_AGE_HOURS',18)};
}

// The admitted US storefront may also have other, candidate-only plans.
// A duplicate capture still covers the same plans but adds no observations.
function kimiAdmission(run, parsed, failed, us) {
  const a = run.kimi_admission;
  if (a.identity_ok !== true || !us || failed.includes('US') || a.matched_storefronts !== parsed ||
      run.status !== (failed.length ? 'failed' : 'succeeded') || parsed + failed.length > 39 ||
      !Array.isArray(run.verified) || ![1,2].includes(a.admitted_items) ||
      ![parsed,parsed-1].includes(a.candidate_storefronts) || !Number.isInteger(a.candidate_items) ||
      a.candidate_items < a.candidate_storefronts || a.candidate_items > 8*a.candidate_storefronts ||
      a.admitted_items + a.candidate_items !== a.matched_items || a.matched_items > 8*parsed ||
      !Number.isInteger(run.inserted) || run.inserted < 0 || run.inserted > a.admitted_items ||
      run.observed !== run.inserted || run.skipped !== a.admitted_items - run.inserted) return null;
  if (a.stability === true) {
    if (failed.length || !Number.isInteger(a.published) || a.published < 0 || a.published > run.inserted ||
        run.verified.length !== Number(a.published > 0) || (a.published && run.verified[0] !== 'US')) return null;
  } else if (run.verified.length) return null;
  return {
    ...(a.stability === true && {published_price_count:a.published}),
    admitted_storefronts:1, admitted_items:a.admitted_items,
    candidate_storefronts:a.candidate_storefronts, candidate_items:a.candidate_items,
    inserted_observation_count:run.inserted, skipped_observation_count:run.skipped,
  };
}

// A target is one requested storefront (no invented plan in an absent region).
// It counts once when at least one verified price carries this run's evidence.
// Never substitute writes, an earlier valid price or a completed HTTP response.
export function scoreRun(run) {
  const web = run.platform === 'web';
  const rows = web ? run.markets : run.stores;
  const evidence = new Map((Array.isArray(rows) ? rows : []).map(row=>[row.country_code,row]));
  const requested = codes(run.requested);
  const targets = requested.length ? requested : web ? codes([...evidence.keys()]) : [];
  const verified = new Set(codes(run.verified));
  const unavailable = [], failed = [], unverified = [];
  let parsed = 0, completed = 0, effective = 0;
  let known = web || Array.isArray(run.verified);
  for (const code of targets) {
    const row = evidence.get(code);
    const done = web ? row?.status === 'complete' : ['available_with_prices','available_no_iap',
      'available_unmatched_items','not_available'].includes(row?.status);
    if (done || row?.http_status > 0) completed++;
    if (!done || run.transient?.includes(code)) failed.push(code);
    if (row?.status === 'not_available') unavailable.push(code);
    const matched = web ? done : row?.status === 'available_with_prices';
    if (matched) parsed++;
    if (web && matched && row.verified_this_run == null) known = false;
    if (matched && !run.transient?.includes(code) &&
      (web ? row.verified_this_run > 0 : verified.has(code))) effective++;
    else unverified.push(code);
  }
  const count = targets.length;
  const allUnavailable = count > 0 && unavailable.length === count;
  if (allUnavailable || (!failed.length && !parsed)) known = true;
  if (!known || !count) effective = null;
  const isolated = run.anomalies || (web && targets.some(code=>evidence.get(code)?.decisions?.includes('isolated')));
  const kimi = run.product === 'kimi' && run.platform === 'ios';
  const mixed = kimi && run.kimi_admission != null;
  const admission = mixed && kimiAdmission(run, parsed, failed,
    targets.includes('US') && evidence.get('US')?.status === 'available_with_prices');
  const candidates = mixed ? Boolean(admission)
    : kimi && run.status === 'succeeded' && parsed > 0 && run.review_candidates === true;
  if (mixed && !admission) effective = null;
  const pending = run.waiting || candidates || (web && targets.some(code=>evidence.get(code)?.decisions?.includes('waiting')));
  const cooldown = !run.inserted && parsed > 0 && run.skipped >= parsed && !isolated && !pending;
  let event = 'ok';
  if (!count) event = 'unknown_scope';
  else if (allUnavailable) event = 'all_unavailable';
  else if (failed.length === count) event = 'failed';
  else if (run.status === 'failed' && !failed.length) event = 'review_or_job_failed';
  else if (failed.length) event = 'partial_failure';
  else if (effective === 0) {
    if (isolated) event = 'isolated';
    else if (pending) event = 'pending_review';
    else if (cooldown) event = 'sampling_cooldown';
    else event = 'zero_effective';
  } else if (effective === null) event = 'unknown_evidence';
  return {
    product:run.product, platform:run.platform, schedule:run.schedule,
    started_at:run.started_at, status:run.status, event, targets, completed, parsed, effective,
    rate:effective === null ? null : effective/count, failed, unavailable,
    affected: known ? unverified : failed,
    ...admission,
    ...(candidates && {review_markets:targets.filter(code=>
      evidence.get(code)?.status==='available_with_prices' && !failed.includes(code) &&
      !verified.has(code))}),
  };
}

const urgent = new Set(['all_unavailable','failed','review_or_job_failed','zero_effective','partial_failure','coverage_drop','isolated']);
function classifyRuns(runs) {
  const scopes = new Map();
  for (const run of runs) {
    if (run.review_retry || !['failed','succeeded'].includes(run.status)) continue;
    const item = scoreRun(run);
    const key = [item.product,item.platform,item.schedule,item.targets.join(',')].join('/');
    if (!scopes.has(key)) scopes.set(key, new Map());
    // A replayed capture or retry never increments the independent sample count.
    scopes.get(key).set(valid(item.started_at),item);
  }
  const out=[];
  for (const scope of scopes.values()) {
    const ordered = [...scope.values()].sort((a,b)=>valid(a.started_at)-valid(b.started_at));
    let previous, consecutive=0;
    const history=[];
    for (const row of ordered) {
      if (row.event === 'ok') {
        if (history.length === 7) {
          const median = [...history].sort((a,b)=>a-b)[3];
          if (median-row.effective >= Math.max(3,0.30*row.targets.length)) row.event='coverage_drop';
        }
        if (row.event === 'ok') {
          history.push(row.effective);
          if (history.length>7) history.shift();
        }
      }
      consecutive = row.event === previous?.event ? consecutive+1 : 1;
      if (row.event === 'ok' && row.effective === row.targets.length && urgent.has(previous?.event)) row.event='recovered';
      row.consecutive=consecutive;
      row.severity = !urgent.has(row.event) ? 'info'
        : consecutive > 1 && row.effective === 0 ? 'critical' : 'warning';
      previous=row;
    }
    out.push(ordered);
  }
  return out;
}

export function summarizeRuns(runs) {
  return classifyRuns(runs).map(scope=>scope.at(-1));
}

// The latest signal for a storefront wins even if it came from a narrower
// retry. Keep its scope history above, but only page once per incident level.
export function incidentChanges(coverage) {
  const latest=new Map();
  for (const item of [...coverage].sort((a,b)=>valid(a.started_at)-valid(b.started_at))) {
    const affected=new Set(item.affected);
    for (const country of item.targets) {
      const key=[item.product,item.platform,country].join('/');
      const previous=latest.get(key);
      // A new listing can resolve a storefront outage without verifying any
      // price. Preserve the incident for regions still returning 404.
      if (item.review_markets?.includes(country) &&
          (['pending_review','partial_failure'].includes(item.event) || item.published_price_count > 0)) {
        if (['all_unavailable','failed','partial_failure','pending_review'].includes(previous?.event)) {
          latest.set(key,{key,event:'pending_review',severity:'info',changed:previous.event!=='pending_review',checked_at:item.started_at});
        }
      } else if (!affected.has(country) && item.effective!=null) {
        if (previous && previous.event!=='recovered') {
          latest.set(key,{key,event:'recovered',severity:'info',changed:true,checked_at:item.started_at});
        } else latest.delete(key);
      } else if (affected.has(country) && urgent.has(item.event)) {
        const changed=previous?.event!==item.event || previous?.severity!==item.severity;
        latest.set(key,{key,event:item.event,severity:item.severity,changed,checked_at:item.started_at});
      }
    }
  }
  return [...latest.values()].filter(Boolean);
}

function staleReason(row) {
  if (row.product === 'shadowrocket') return 'paid_app_manual_review';
  if (row.platform !== 'ios') return 'web_evidence_due';
  if (row.identity_due) return 'identity_isolation_due';
  if (row.has_usd===false) return 'missing_usd';
  if (row.queued==null) return 'unknown_focused_scope';
  if (!row.queued) return 'missing_focused_scope';
  const since = valid(row.checked ?? row.created);
  if (row.successes >= 3 ||
    (['not_available','available_no_iap'].includes(row.app_state) && valid(row.app_at)>since) ||
    (row.plan_state === 'confirmed_absent' && valid(row.plan_at)>since)) return 'isolation_due';
  return 'awaiting_focused_rechecks';
}

export function summarizePrices(rows,now,limits) {
  const attention=[], scopes=new Map(), review={total:0,older_30_days:0,groups:[]};
  const pending=new Map();
  for (const row of rows) {
    const {product,plan,platform,country,checked}=row;
    const key=[product,plan,platform].join('/');
    const ageHours=(+now-valid(checked))/hour;
    if (row.status === 'review') {
      review.total++;
      const old=ageHours>30*24;
      if (old) review.older_30_days++;
      const reason=row.plan_status==='archived' ? 'archived_plan'
        : ['not_available','available_no_iap'].includes(row.app_state) ? row.app_state
        : ['pending_absence','confirmed_absent'].includes(row.plan_state) ? row.plan_state
        : row.quality || 'unknown';
      const groupKey=key+'/'+reason;
      if (!pending.has(groupKey)) pending.set(groupKey,{product,plan,platform,plan_status:row.plan_status,reason,
        countries:[],older_30_days:0,oldest_check:null,latest_evidence:null});
      const group=pending.get(groupKey);
      for(const stamp of [checked,row.app_at,row.plan_at]) {
        if (stamp && (!group.latest_evidence || valid(group.latest_evidence)<valid(stamp))) group.latest_evidence=stamp;
      }
      group.countries.push(country);
      if (old) group.older_30_days++;
      if (checked && (!group.oldest_check || valid(group.oldest_check)>valid(checked))) group.oldest_check=checked;
      continue;
    }
    if (row.status !== 'published') continue;
    if (!scopes.has(key)) scopes.set(key,{product,plan,platform,published:0,verified_in_window:0,with_current_fx:0});
    const scope=scopes.get(key);
    scope.published++;
    const paid=product==='shadowrocket';
    const days=paid ? limits.paidDays : limits.priceDays;
    const deadline=valid(checked)+days*24*hour;
    const fxAge=(+now-valid(row.fx_at))/hour;
    const fxOk=row.currency==='USD' || (fxAge>=0 && fxAge<=limits.fxHours);
    const fresh=ageHours>=0 && ageHours<=days*24 && row.quality==='verified' && row.has_usd!==false;
    if (fresh) scope.verified_in_window++;
    if (fresh && fxOk) scope.with_current_fx++;
    let state;
    if (!(ageHours>=0)) state='invalid_clock';
    else if (ageHours>days*24) state='expired';
    else if (row.quality!=='verified') state='unverified';
    else if (row.has_usd===false) state='missing_usd';
    else if (deadline-+now<=48*hour) state='due_48h';
    else if (!fxOk) state='fx_unavailable';
    else if (paid && ageHours>=5*24) state='prepare_paid_app';
    else if (ageHours>7*24) state='watch';
    else continue;
    attention.push({product,plan,platform,country,state,checked,deadline:Number.isFinite(deadline)?iso(deadline):null,
      fx_ok:fxOk,reason:paid ? 'paid_app_manual_review'
        : state==='expired' && ageHours>14*24 ? staleReason(row) : state,
      ...(row.platform==='ios' && !paid ? {app_state:row.app_state, app_at:row.app_at,
        plan_state:row.plan_state, plan_at:row.plan_at,
        missing:row.missing, queued:row.queued, successes:row.successes, job_state:row.job_state} : {})});
  }
  review.groups=[...pending.values()];
  return {attention:attention.sort((a,b)=>(a.deadline??'').localeCompare(b.deadline??'')),review,scopes:[...scopes.values()]};
}

// Read only explicitly selected, non-personal evidence. In particular omit raw
// pages, URLs, run logs, request context, account data and operator identities.
const runSql = `
  WITH history AS (
    SELECT p.slug AS product,j.schedule,r.status,r.started_at,r.id AS run_id,
      CASE WHEN r.collector_kind='app_store' THEN 'ios' ELSE 'web' END AS platform,
      COALESCE(r.raw_payload->'collector_payload',r.raw_payload) AS payload
    FROM collector_job_runs r
    JOIN collector_jobs j ON j.id=r.job_id AND j.product_id=r.product_id
    JOIN products p ON p.id=r.product_id AND p.status='published'
    WHERE r.status IN ('succeeded','failed') AND j.status<>'archived'
      AND r.started_at<=NOW()
      AND r.started_at>NOW()-CASE WHEN j.schedule='weekly_full' THEN interval '60 days' ELSE interval '14 days' END
      AND (r.collector_kind='app_store' OR (r.collector_kind='pricing_page'
        AND j.job_config->>'official_web_source_key' IN ('spotify','apple-music')
        AND j.job_config->>'official_web_source_key'=p.slug))
  )
  SELECT product,platform,schedule,status,started_at,
    COALESCE(payload->'requested_country_codes',payload->'country_codes') AS requested,
    payload->'transient_country_codes' AS transient,payload->'review_only_retry' AS review_retry,
    payload#>'{collection_evidence,verified_country_codes}' AS verified,
    payload#>'{collection_evidence,observed_count}' AS observed,
    payload#>'{collection_evidence,anomaly_count}' AS anomalies,
    payload#>'{collection_evidence,pending_stability_count}' AS waiting,
    payload @> '{"app_store_id":"6826112518","developer_id":"6825736926","review_only":true,
      "publication_eligible":false,"collection_outcome":"kimi_review_only","review_state":"pending_review"}'::jsonb
      AS review_candidates,
    CASE WHEN product='kimi' AND platform='ios' AND
      (payload->>'collection_outcome' IN ('kimi_us_plus_pending','kimi_us_plus_stability') OR
       payload @> '{"publication_eligible":true}'::jsonb OR
       payload @> '{"app_store_id":"6826112518","collection_outcome":"partial_success","review_only":false}'::jsonb)
      THEN jsonb_build_object(
        'identity_ok', payload @> '{"app_store_id":"6826112518","developer_id":"6825736926",
          "bundle_id":"com.moonshot.kimichat-oversea","review_only":false,
          "review_state":"pending_review","admitted_storefronts":1}'::jsonb
          AND CASE WHEN payload->>'collection_outcome'='kimi_us_plus_stability' THEN
            status='succeeded' AND payload @> '{"publication_eligible":true,"auto_review_status":"succeeded",
              "approval_id":"APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE","scheduled_sample":true}'::jsonb
            AND payload->>'scheduled_run_id'=run_id::text
            AND payload->'review_outcome'=payload->'collection_evidence'
            AND payload->'published_price_count'=payload#>'{collection_evidence,published_price_count}'
          ELSE payload @> '{"publication_eligible":false,"published_price_count":0}'::jsonb
            AND (payload->>'collection_outcome'='partial_success')=(status='failed') END
          AND payload->'inserted'=payload->'inserted_observation_count'
          AND payload->'skipped'=payload->'skipped_observation_count',
        'stability',payload->>'collection_outcome'='kimi_us_plus_stability',
        'published',payload->'published_price_count',
        'matched_items',payload->'matched_items','matched_storefronts',payload->'matched_storefronts',
        'candidate_items',payload->'candidate_items','candidate_storefronts',payload->'candidate_storefronts',
        'admitted_items',payload->'admitted_items')
    END AS kimi_admission,
    COALESCE(payload->'inserted',payload->'inserted_observation_count') AS inserted,
    COALESCE(payload->'skipped',payload->'skipped_observation_count') AS skipped,
    (SELECT json_agg(json_build_object('country_code',e->>'country_code','status',e->>'status','http_status',e->'http_status'))
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(payload#>'{collection_evidence,storefront_evidence}')='array'
        THEN payload#>'{collection_evidence,storefront_evidence}' ELSE '[]'::jsonb END) e) AS stores,
    (SELECT json_agg(json_build_object('country_code',e->>'country_code','status',e->>'status','http_status',e->'http_status',
        'verified_this_run',e->'verified_this_run','decisions',jsonb_path_query_array(e,'$.auto_review.decisions[*].decision')))
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(payload->'markets')='array'
        THEN payload->'markets' ELSE '[]'::jsonb END) e) AS markets,
    CASE WHEN started_at>NOW()-interval '14 days' THEN payload->'unmatched_plan_candidates' END AS unmatched
  FROM history ORDER BY started_at DESC`;

const priceSql = `
  WITH stale_jobs AS (
    SELECT DISTINCT ON(product_id) product_id,status,job_config,
      ARRAY(SELECT UPPER(jsonb_array_elements_text(job_config->'country_codes'))) AS countries
    FROM collector_jobs WHERE schedule='stale_refresh' AND status<>'archived'
    ORDER BY product_id,updated_at DESC
  ), fx AS (
    SELECT quote_currency,max(fetched_at) AS fetched_at FROM latest_exchange_rates
    WHERE base_currency='USD' AND rate>0 GROUP BY quote_currency
  ), overdue_products AS (
    SELECT DISTINCT p.slug FROM region_prices r JOIN products p ON p.id=r.product_id
    WHERE r.billing_platform='ios' AND r.status='published'
      AND (r.last_checked_at IS NULL OR r.last_checked_at<NOW()-interval '14 days')
  ), identity_due AS MATERIALIZED (
    SELECT id.region_price_id FROM overdue_products op
    CROSS JOIN LATERAL recurring_app_store_identity_ambiguities(op.slug) id
  )
  SELECT p.slug AS product,pl.slug AS plan,pl.status AS plan_status,c.code AS country,
    r.status,r.billing_platform AS platform,r.currency,r.last_checked_at AS checked,r.created_at AS created,
    r.data_quality AS quality,r.price_usd IS NOT NULL AS has_usd,fx.fetched_at AS fx_at,j.status AS job_state,
    COALESCE(UPPER(c.code)=ANY(j.countries),false) AS queued,
    CASE WHEN UPPER(c.code)=ANY(j.countries) THEN j.job_config->'stale_success_count' END AS successes,
    av.status AS app_state,av.checked_at AS app_at,pa.status AS plan_state,pa.checked_at AS plan_at,
    pa.consecutive_missing_count AS missing,d.region_price_id IS NOT NULL AS identity_due
  FROM region_prices r JOIN products p ON p.id=r.product_id
  JOIN plans pl ON pl.product_id=r.product_id AND pl.id=r.plan_id JOIN countries c ON c.id=r.country_id
  LEFT JOIN fx ON fx.quote_currency=r.currency
  LEFT JOIN stale_jobs j ON j.product_id=p.id AND r.billing_platform='ios'
  LEFT JOIN identity_due d ON d.region_price_id=r.id
  LEFT JOIN app_store_availability_checks av ON av.product_id=p.id AND av.country_id=c.id AND av.billing_platform=r.billing_platform
  LEFT JOIN app_store_plan_availability_checks pa ON pa.product_id=p.id AND pa.plan_id=pl.id AND pa.country_id=c.id
    AND pa.billing_platform=r.billing_platform
  WHERE p.status='published' AND r.status IN ('published','review')
    AND r.billing_platform IN ('ios','web') AND r.price_type='list_price'
  ORDER BY p.slug,pl.slug,r.billing_platform,c.code`;

const jobsSql = `
  SELECT p.slug AS product,j.schedule,j.next_run_at,
    CASE WHEN j.job_config->>'collector_kind'='app_store' THEN 'ios' ELSE 'web' END AS platform,
    (SELECT max(r.started_at) FROM collector_job_runs r WHERE r.job_id=j.id AND r.status='succeeded'
      AND r.finished_at<=NOW() AND r.raw_payload->>'review_only_retry' IS DISTINCT FROM 'true') AS success_at,
    (SELECT min(r.started_at) FROM collector_job_runs r WHERE r.job_id=j.id AND r.status='running') AS running_since
  FROM collector_jobs j JOIN products p ON p.id=j.product_id AND p.status='published'
  WHERE j.status='active' AND (j.job_config->>'collector_kind'='app_store' OR
    (j.job_config->>'official_web_source_key' IN ('spotify','apple-music')
      AND j.job_config->>'official_web_source_key'=p.slug))
  ORDER BY p.slug,j.schedule`;

export async function readSnapshot(db) {
  await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await db.query("SET LOCAL statement_timeout='20s'; SET LOCAL lock_timeout='1s'");
    const {rows:[{at}]} = await db.query('SELECT now() AS at');
    const runs=(await db.query(runSql)).rows;
    const jobs=(await db.query(jobsSql)).rows;
    const prices=(await db.query(priceSql)).rows;
    const plans=(await db.query(`SELECT p.slug AS product_slug,pl.slug AS plan_slug,pl.name AS plan_name,pl.status
      FROM products p JOIN plans pl ON pl.product_id=p.id WHERE p.status='published' AND pl.status<>'archived'`)).rows;
    return {at,runs,jobs,prices,plans};
  } finally {
    await db.query('ROLLBACK');
  }
}

function discovery(runs,plans,now) {
  const specs=JSON.parse(readFileSync(new URL('../data/product-plan-specs.json',import.meta.url),'utf8'));
  const recent=runs.filter(r=>r.platform==='ios' && !r.review_retry && valid(r.started_at)>+now-14*24*hour);
  const entries=recent.map(r=>({product_slug:r.product,
    unmatched_plan_candidates:(Array.isArray(r.unmatched)?r.unmatched:[])
      .map(item=>({name:item?.name,countries:codes(item?.countries)}))}));
  const recurring=aggregateUnmatchedCandidates(entries);
  const seenThisWeek=new Set(recent.filter(r=>valid(r.started_at)>+now-7*24*hour)
    .flatMap(r=>(Array.isArray(r.unmatched)?r.unmatched:[]).map(item=>r.product+'/'+String(item?.name).trim().toLowerCase())));
  return {
    name_drift:findPlanNameDrift(specs,plans),
    candidates:recurring.map(({product_slug,name,countries,seen_runs})=>({
      product_slug,name,countries,seen_runs,
      not_seen_in_last_week: !seenThisWeek.has(product_slug+'/'+name.toLowerCase()),
    })),
  };
}

export function report(snapshot,limits=healthLimits({})) {
  const {runs,prices,jobs,plans}=snapshot;
  const now=new Date(snapshot.at);
  if (!Number.isFinite(+now)) throw Error('invalid_snapshot_clock');
  const lastSuccess=new Map();
  for (const job of jobs) {
    if (job.platform!=='ios') continue;
    const stamp=valid(job.success_at);
    if (stamp>(lastSuccess.get(job.product)??0) && stamp<=+now) lastSuccess.set(job.product,stamp);
  }
  const schedules=jobs.map(job=>({
    ...job,
    overdue:!job.running_since && +now-valid(job.next_run_at)>2*hour,
    running_overdue:+now-valid(job.running_since)>limits.runningMinutes*60000,
    product_run_clock:job.platform!=='ios' ? null : !lastSuccess.has(job.product) ? 'never_succeeded'
      : +now-lastSuccess.get(job.product)>limits.iosRunDays*24*hour ? 'past_run_limit' : 'ok',
  }));
  const classified=classifyRuns(runs);
  const coverage=classified.map(scope=>scope.at(-1));
  const pricesReport=summarizePrices(prices,now,limits);
  const incidents=incidentChanges(classified.flat());
  return {observed_at:iso(+now),limits,incidents,mode:'read_only',schedules,coverage,...pricesReport,
    discovery:discovery(runs,plans,now)};
}

async function main() {
  const [mode,...extra]=process.argv.slice(2);
  if (!['--database','--replay'].includes(mode) || extra.length) {
    throw Error('usage: report-collector-health.mjs --database | --replay < snapshot.json');
  }
  let snapshot;
  if (mode==='--replay') snapshot=JSON.parse(readFileSync(0,'utf8'));
  else {
    if (!process.env.DATABASE_URL) throw Error('DATABASE_URL required');
    const root=process.env.GEOSUB_FRONTEND_DIR || path.resolve(import.meta.dirname,'../../ai-price-site');
    const {Client}=createRequire(path.resolve(root,'package.json'))('pg');
    const db=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,
      application_name:'geosub_collector_health_read_only'});
    try {
      await db.connect();
      snapshot=await readSnapshot(db);
    } finally { await db.end(); }
  }
  console.log(JSON.stringify(report(snapshot,healthLimits(process.env)),null,2));
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  main().catch(err=>{
    // Even connection errors may include host names or user data.
    console.error('Collector health report unavailable. Check mode, snapshot, read access and schema.',
      /^[0-9A-Z]{5}$/.test(err?.code) ? err.code : '');
    process.exitCode=1;
  });
}
