import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { scoreRun } from './report-collector-health.mjs';

const source = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const catalog = JSON.parse(source('../data/product-plan-specs.json')).kimi;
const scope = catalog.review_storefront;

test('Kimi daily report distinguishes review candidates, outages and verified samples', () => {
  const input = { product: 'kimi', platform: 'ios', status: 'succeeded', requested: ['US'], verified: [],
    review_candidates: true, stores: [{ country_code: 'US', status: 'available_with_prices' }] };
  assert.equal(scoreRun(input).event, 'pending_review');
  assert.equal(scoreRun(input).effective, 0);
  assert.equal(scoreRun({ ...input, product: 'other' }).event, 'zero_effective');
  assert.equal(scoreRun({ ...input, status: 'failed' }).event, 'review_or_job_failed');
  assert.equal(scoreRun({ ...input, stores: [{ country_code: 'US', status: 'not_available' }] }).event, 'all_unavailable');
});

test('PowerShell persists all Kimi evidence and reviews only eligible scheduled US Plus samples', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'kimi-runner-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'scripts');
  mkdirSync(dir);
  mkdirSync(path.join(root, 'data'));
  const write = (name, data) => writeFileSync(path.join(dir, name), data);
  write('../data/product-plan-specs.json', JSON.stringify({ kimi: catalog }));
  write('app-store-plan-specs.ps1', source('app-store-plan-specs.ps1'));

  // Keep the real command dispatch, result parsing, per-job transaction and
  // batch exit. Replace housekeeping, network and database entry points.
  const runner = source('run-collector-jobs.ps1');
  const marker = runner.indexOf('$promoClaim = $null');
  const dispatch = runner.indexOf('$jobs = @(Get-DueJobs)');
  assert.ok(marker > 0 && dispatch > marker);
  write('run.ps1', runner.slice(0, marker) + `
function Get-DueJobs { Get-Content "$PSScriptRoot/jobs.json" -Raw | ConvertFrom-Json }
function Invoke-PsqlJson {
  param($Sql)
  if ($Sql.Contains("INSERT INTO collector_job_runs")) {
    if ($job.job_config.release_test -and ($Sql.Contains("'scheduled_sample', TRUE") -eq $Force.IsPresent)) {
      throw "Unexpected scheduled marker."
    }
    return @{id=$job.id}
  }
  if ($Sql.Contains("run_app_store_stability_auto_review(FALSE, 3, 80, 14)")) {
    return @{product_slug="kimi"; country_code="US"; plan_slug="moderato"; reason_code="app_store_review_failed"}
  }
  if ($Sql.Contains("WITH samples AS") -and $Sql.Contains($Payload.scheduled_run_id) -and
      $Sql.Contains("rp.last_checked_at=o.observed_at")) {
    return [pscustomobject]@{observed_count=2; published_price_count=2; verified_country_codes=@("US")}
  }
  throw "Unexpected SQL query."
}
function Invoke-Psql {
  param($Sql)
  if ($job.job_config.release_test -and !$Force -and ($Sql.Contains("collected_waiting_review") -or
      $Sql.Contains("refresh_matching_app_store_prices") -or $Sql.Contains("reconcile_app_store_identity_ambiguities"))) { return }
  if (!$Sql.StartsWith("BEGIN;") -or (Test-Path "$PSScriptRoot/$($job.id).sql")) { throw "Unexpected SQL write." }
  [IO.File]::WriteAllText("$PSScriptRoot/$($job.id).sql", $Sql)
}
function Get-AppStoreReviewOutcome {
  if ($job.job_config.app_store_id -ne "6474233312") { throw "Read legacy evidence." }
  return @{ verified_country_codes=@("US"); observed_count=4; published_price_count=3 }
}
` + runner.slice(dispatch));
  const old = source('collect-app-store-prices.ps1');
  write('collect-app-store-prices.ps1', old.slice(0, old.indexOf('function Get-BoundedEnvironmentInteger')) +
    old.slice(old.indexOf('function Get-AvailabilityStatusFromError'), old.indexOf('function Record-AppStoreAvailability')) + `
function Get-AppStoreHtml { throw "HTTP 404" }
function Get-AppStoreRenderedPage {
  if ($CountryCodes.Count -eq 1 -and $code -eq 'US') { throw "Timed out" }
  throw "HTTP 404"
}
function Get-AppStoreUrl { return "https://example.invalid/" }
function Record-AppStoreAvailability {
  param($Status, $HttpStatus)
  if ($Status -eq "unknown_error") { return }
  if ($Status -ne "not_available" -or $HttpStatus -ne 404) { throw "Availability evidence missing." }
}
$usdRates = @{ Rates = @{ USD=1 } }
$countriesByCode = @{}
foreach ($code in $CountryCodes) { $countriesByCode[$code] = @{ currency="USD" } }
` + old.slice(old.lastIndexOf('$summary = @{')));
  write('collect-google-play-prices.ps1', 'Write-Host "Other product completed."');
  write('collect-app-store-prices.mjs', `
import fs from 'node:fs';
const arg = key => process.argv[process.argv.indexOf('--' + key) + 1];
const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures.json', import.meta.url)))[arg('country-codes')];
if (fixture.approval_id && process.argv.includes('--scheduled-run-id')) fixture.scheduled_run_id ??= arg('scheduled-run-id');
console.log('Using App Store app id ' + arg('app-id') + ' for ' + arg('product-slug') + '.');
console.log('GEOSUB_COLLECTION_RESULT=' + JSON.stringify(fixture));
if (fixture.collection_outcome !== 'complete') process.exitCode = 1;
`);
  const fixtures = {};
  function job(codes, schedule = 'daily', changes = {}) {
    return { id: randomUUID(), product_slug: 'kimi', schedule, error_count: 4, job_config: {
      collector_kind: 'app_store', app_store_id: scope.app_store_id, collector_runtime: 'mjs',
      country_codes: codes, ...changes,
    } };
  }
  function sample(codes, outcome, transient = []) {
    const matched = outcome !== 'no_matching_prices';
    const rows = codes.filter(c => !transient.includes(c)).map(country_code => ({
      country_code, captured_at: '2026-12-28T02:01:00.123Z', final_url: 'https://example.invalid/',
      http_status: matched ? 200 : 404, status: matched ? 'available_with_prices' : 'not_available',
      items: !matched ? [] : scope.plans.map(p => ({ plan_slug: p.slug, item_name: p.aliases[0],
        raw_price: 1, currency: 'USD', price_text: "Test's $1", billing_cycle: p.billing_cycle })),
    }));
    fixtures[codes.join(',')] = { app_store_id: scope.app_store_id, developer_id: scope.developer_id,
      review_only: true, publication_eligible: false, requested_country_codes: codes,
      collection_outcome: outcome, inserted: 0, review_state: matched && rows.length ? 'pending_review' : 'no_matching_prices',
      transient_failures: transient.length, transient_country_codes: transient, review_storefronts: rows,
      matched_storefronts: matched ? rows.length : 0, matched_items: rows.flatMap(row => row.items).length };
    return job(codes);
  }
  const legacy = job(['US', 'JP'], 'weekly_full', { app_store_id: catalog.app_store_id, collector_runtime: 'ps1' });
  const candidate = sample(scope.country_codes, 'complete');
  const empty = sample(['GB'], 'no_matching_prices');
  const partial = sample(['FR','US'], 'partial_success', ['US']);
  partial.error_count = 0;
  sample(['US'], 'transient_failure', ['US']);
  const retryScope = { operational_state: 'app_store_partial_retry', retry_country_codes: ['US'] };
  const retries = [1,2,3,4].map(error_count => ({ ...job(scope.country_codes, 'daily', retryScope), error_count }));
  const oldRetry = { ...job(scope.country_codes, 'weekly_full', { ...retryScope,
    app_store_id: catalog.app_store_id, collector_runtime: 'ps1' }), error_count: 3 };
  const otherRetry = { ...oldRetry, id: randomUUID(), product_slug: 'other' };
  const invalid = sample(['CA'], 'complete');
  fixtures.CA.publication_eligible = true;
  const retry = job(scope.country_codes, 'daily', { operational_state: 'app_store_partial_retry', retry_country_codes: ['GB'] });
  const mismatch = job(['AR']);
  fixtures.AR = fixtures[scope.country_codes.join(',')];
  const repairs = ['stale_refresh','coverage_refresh','anomaly_watch'].map(schedule => job(['GB'], schedule));
  const other = { id: randomUUID(), product_slug: 'other', job_config: { collector_kind: 'google_play', google_play_package: 'test' } };
  write('jobs.json', JSON.stringify([legacy, candidate, empty, partial, ...retries, oldRetry, otherRetry,
    invalid, retry, mismatch, ...repairs, other]));
  write('fixtures.json', JSON.stringify(fixtures));
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', 'run.ps1'], { cwd: dir,
    encoding: 'utf8', env: { ...process.env, GEOSUB_CONTENT_DISTRIBUTION: '' } });
  assert.match(result.stdout, /Checked: 17\. Succeeded: 2\. Skipped: 3\. Failed: 12\./, result.stderr + result.stdout);
  assert.notEqual(result.status, 0);
  const sql = job => readFileSync(path.join(dir, job.id + '.sql'), 'utf8');
  const payload = job => JSON.parse(sql(job).match(/raw_payload = .+ \|\| '(.+)'::jsonb/)[1].replaceAll("''", "'"));
  for (const j of [legacy, empty]) {
    assert.equal(payload(j).collection_outcome, 'no_matching_prices');
    assert.equal(payload(j).app_store_id, j.job_config.app_store_id);
    assert.deepEqual(payload(j).collection_evidence.verified_country_codes, []);
    assert.match(sql(j), /status = 'failed'/);
    assert.match(sql(j), /status = 'active'/);
    assert.doesNotMatch(sql(j), /retry_exhausted|retry_scheduled|success_count \+ 1/);
  }
  assert.match(sql(legacy), /INTERVAL '7 days'/);
  assert.match(sql(empty), /INTERVAL '24 hours'/);
  const record = payload(candidate);
  assert.equal(record.collection_outcome, 'kimi_review_only');
  assert.equal(record.matched_storefronts, 39);
  assert.equal(record.matched_items, 312);
  assert.equal(record.inserted_observation_count, 0);
  assert.equal(record.published_price_count, 0);
  assert.equal(record.review_outcome, undefined);
  assert.deepEqual(record.review_storefronts, fixtures[scope.country_codes.join(',')].review_storefronts);
  assert.match(sql(partial), /app_store_partial_retry/);
  for (const [i, j] of [partial, ...retries.slice(0, 2)].entries()) {
    assert.match(sql(j), /'retry_country_codes', '\["US"\]'::jsonb/);
    assert.ok(sql(j).includes("INTERVAL '" + ['30 minutes','2 hours','6 hours'][i] + "'"));
  }
  for (const j of [oldRetry, ...retries.slice(2)]) {
    assert.deepEqual(payload(j).requested_country_codes, ['US']);
    assert.deepEqual(payload(j).transient_country_codes, ['US']);
    assert.match(sql(j), /status = 'failed'/);
    assert.match(sql(j), /status = 'active'/);
    assert.match(sql(j), /error_count = error_count \+ 1/);
    assert.match(sql(j), j === oldRetry ? /INTERVAL '7 days'/ : /INTERVAL '24 hours'/);
    assert.match(sql(j), /- 'operational_state'.*- 'retry_country_codes'/);
    assert.doesNotMatch(sql(j), /app_store_(partial|transient)_retry|[,-] 'country_codes'/);
  }
  assert.match(sql(otherRetry), /app_store_transient_retry/);
  assert.match(sql(invalid), /identity mismatch/);
  assert.deepEqual(payload(retry).requested_country_codes, ['GB']);
  assert.equal(payload(retry).collection_outcome, 'no_matching_prices');
  assert.match(sql(mismatch), /scope differs/);
  for (const j of repairs) {
    assert.match(sql(j), /status = 'skipped'/);
    assert.match(sql(j), /status = 'paused'/);
    assert.doesNotMatch(sql(j), /_success_count|success_count \+ 1/);
  }
  assert.match(sql(other), /status = 'succeeded'/);

  function release(codes, corrupt = () => {}) {
    const j = sample(codes, 'complete');
    j.job_config.release_test = true;
    const receipt = fixtures[codes.join(',')];
    Object.assign(receipt, {review_only:false,publication_eligible:true,bundle_id:scope.bundle_id,
      approval_id:'APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE',admitted_storefronts:1,admitted_items:2,
      candidate_storefronts:codes.length,candidate_items:receipt.matched_items-2,inserted:2,skipped:0});
    for (const rule of scope.observation_admission.plans) {
      const item = receipt.review_storefronts[0].items.find(p => p.plan_slug === rule.slug);
      Object.assign(item,{admitted:true,item_name:rule.item_name,billing_cycle:rule.billing_cycle,raw_price:rule.baseline_usd});
    }
    corrupt(receipt, receipt.review_storefronts[0].items.find(p => p.admitted));
    return j;
  }
  const good = release(['US']);
  const bad = [
    release(['US','CA'], (_,item) => { item.raw_price = 22.81; }),
    release(['US','JP'], (_,item) => { item.billing_cycle = 'yearly'; }),
    release(['US','GB'], r => { r.scheduled_run_id = randomUUID(); }),
    release(['US','FR'], r => { r.approval_id = 'unapproved'; }),
  ];
  function runRelease(jobs, extra = []) {
    write('jobs.json', JSON.stringify(jobs));
    write('fixtures.json', JSON.stringify(fixtures));
    return spawnSync('pwsh',['-NoProfile','-NonInteractive','-File','run.ps1',...extra],
      {cwd:dir,encoding:'utf8',env:{...process.env,GEOSUB_CONTENT_DISTRIBUTION:''}});
  }
  const batch = runRelease([good,...bad]);
  assert.match(batch.stdout,/Checked: 5\. Succeeded: 1\. Skipped: 0\. Failed: 4\./,batch.stderr+batch.stdout);
  for (const j of bad) assert.match(sql(j),/identity mismatch/);
  const accepted = payload(good);
  assert.equal(accepted.collection_outcome,'kimi_us_plus_stability');
  assert.equal(accepted.auto_review_status,'succeeded');
  assert.deepEqual(accepted.collection_evidence,accepted.review_outcome);
  assert.deepEqual(accepted.review_outcome.verified_country_codes,['US']);
  assert.equal(accepted.review_outcome.storefront_evidence.length,1);
  assert.equal(accepted.published_price_count,2);
  const forced = release(['US']);
  runRelease([forced],['-Force']);
  assert.match(sql(forced),/Invalid Kimi scheduled admission/);
});
