#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${GEOSUB_ENV_FILE:-/etc/geosub/geosub.env}"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

BACKEND_DIR="${GEOSUB_BACKEND_DIR:-/opt/geosub/geosub-backend}"
FRONTEND_DIR="${GEOSUB_FRONTEND_DIR:-/opt/geosub/ai-price-site}"
source "$(dirname "$0")/db-transport.sh"

DB_CONTAINER="${GEOSUB_DB_CONTAINER:-geosub-postgres}"
DB_NAME="${GEOSUB_DB_NAME:-geosub_app}"
DB_USER="${GEOSUB_DB_USER:-geosub_admin}"
WEB_HEALTH_URL="${GEOSUB_WEB_HEALTH_URL:-http://127.0.0.1:3000/api/health}"
PUBLIC_SITE_URL="${GEOSUB_PUBLIC_SITE_URL:-https://geosub.org}"
PUBLIC_WWW_URL="${GEOSUB_PUBLIC_WWW_URL:-https://www.geosub.org/}"
CANONICAL_SITE_URL="${GEOSUB_CANONICAL_SITE_URL:-$PUBLIC_SITE_URL}"
MAX_SITEMAP_URLS="${GEOSUB_MAX_SITEMAP_URLS:-500}"
MIN_SITEMAP_URLS="${GEOSUB_MIN_SITEMAP_URLS:-80}"
MAX_EXCHANGE_RATE_AGE_HOURS="${GEOSUB_MAX_EXCHANGE_RATE_AGE_HOURS:-18}"
REQUIRED_EXCHANGE_RATE_QUOTES="AED,ARS,AUD,BRL,CAD,CHF,CLP,CNY,COP,DKK,EGP,EUR,GBP,HKD,IDR,ILS,INR,JPY,KES,KRW,MXN,MYR,NGN,NOK,NZD,PHP,PKR,PLN,SAR,SEK,SGD,THB,TRY,TWD,VND,ZAR"
MIN_PUBLISHED_SUBSCRIPTION_USD="${GEOSUB_MIN_PUBLISHED_SUBSCRIPTION_USD:-1}"
MAX_PUBLISHED_PRICE_AGE_DAYS="${GEOSUB_MAX_PUBLISHED_PRICE_AGE_DAYS:-14}"
MAX_APP_STORE_PRODUCT_RUN_AGE_DAYS="${GEOSUB_MAX_APP_STORE_PRODUCT_RUN_AGE_DAYS:-8}"
LOGO_STORAGE_DIR="${GEOSUB_LOGO_STORAGE_DIR:-/var/lib/geosub/product-logos}"
BACKUP_DIR="${GEOSUB_BACKUP_DIR:-/opt/geosub/backups}"
MAX_BACKUP_AGE_HOURS="${GEOSUB_MAX_BACKUP_AGE_HOURS:-30}"

failures=0
warnings=0

pass() {
  printf 'OK    %s\n' "$1"
}

warn() {
  warnings=$((warnings + 1))
  printf 'WARN  %s\n' "$1"
}

fail() {
  failures=$((failures + 1))
  printf 'FAIL  %s\n' "$1"
}

psql_scalar() {
  local sql="$1"
  geosub_db_exec psql \
    -U "$DB_USER" \
    -d "$DB_NAME" \
    -v ON_ERROR_STOP=1 \
    -qtAX \
    -c "$sql" | tr -d '\r' | tail -n 1
}

check_required_path() {
  local label="$1"
  local path="$2"

  if [[ -e "$path" ]]; then
    pass "$label exists: $path"
  else
    fail "$label missing: $path"
  fi
}

check_table() {
  local table="$1"
  local result

  result="$(psql_scalar "SELECT CASE WHEN to_regclass('public.${table}') IS NULL THEN 'missing' ELSE 'ok' END;")"
  if [[ "$result" == "ok" ]]; then
    pass "table public.${table}"
  else
    fail "table public.${table} missing"
  fi
}

check_relation() {
  local relation="$1"
  local result

  result="$(psql_scalar "SELECT CASE WHEN to_regclass('public.${relation}') IS NULL THEN 'missing' ELSE 'ok' END;")"
  if [[ "$result" == "ok" ]]; then
    pass "relation public.${relation}"
  else
    fail "relation public.${relation} missing"
  fi
}

check_index() {
  local index_name="$1"
  local result

  result="$(psql_scalar "SELECT CASE WHEN to_regclass('public.${index_name}') IS NULL THEN 'missing' ELSE 'ok' END;")"
  if [[ "$result" == "ok" ]]; then
    pass "index public.${index_name}"
  else
    fail "index public.${index_name} missing"
  fi
}

registered_migration_checksum() {
  local filename="$1"
  psql_scalar "SELECT COALESCE((SELECT checksum FROM geosub_schema_migrations WHERE filename = '${filename}'), '');"
}

checksum_is_listed() {
  local checksum="$1"
  local csv="$2"
  [[ ",$csv," == *",$checksum,"* ]]
}

check_schema_migration_entry() {
  local filename="$1"
  local legacy_filename="$2"
  local legacy_checksums="$3"
  local is_baseline="$4"
  local canonical_checksum legacy_checksum compatibility_sql structure_compatible

  canonical_checksum="$(registered_migration_checksum "$filename")"
  if [[ -n "$canonical_checksum" ]]; then
    pass "migration applied: $filename"
    return
  fi

  legacy_checksum="$(registered_migration_checksum "$legacy_filename")"
  if [[ -n "$legacy_checksum" ]]; then
    if checksum_is_listed "$legacy_checksum" "$legacy_checksums"; then
      pass "migration legacy-compatible: $legacy_filename -> $filename"
    else
      fail "legacy migration checksum drift: $legacy_filename"
    fi
    return
  fi

  if [[ "$legacy_baseline_ready" == "1" && "$is_baseline" == "1" ]]; then
    pass "migration baseline-compatible: $filename"
    return
  fi

  compatibility_sql="$(node "$migration_manifest" compatibility-sql "$filename" --frontend-dir="$FRONTEND_DIR")"
  if [[ -n "$compatibility_sql" ]]; then
    structure_compatible="$(psql_scalar "$compatibility_sql")"
    if [[ "$structure_compatible" == "t" ]]; then
      pass "migration structure-compatible: $filename"
      return
    fi
  fi

  fail "migration missing or incompatible: $filename"
}

check_prisma_migration() {
  local migration_name="$1"
  local result

  result="$(psql_scalar "SELECT CASE WHEN EXISTS (SELECT 1 FROM _prisma_migrations WHERE migration_name = '${migration_name}' AND finished_at IS NOT NULL AND rolled_back_at IS NULL) THEN 'ok' ELSE 'missing' END;")"
  if [[ "$result" == "ok" ]]; then
    pass "Prisma migration applied: $migration_name"
  else
    fail "Prisma migration missing or incomplete: $migration_name"
  fi
}

check_unit_active() {
  local unit="$1"

  if ! command -v systemctl >/dev/null 2>&1; then
    warn "systemctl not available; skipped $unit"
    return
  fi

  if systemctl is-active --quiet "$unit"; then
    pass "systemd active: $unit"
  else
    fail "systemd inactive: $unit"
  fi
}

check_timer_enabled_active() {
  local timer="$1"

  # Rolling releases preserve the operator's prior active/enabled state.
  if [[ -n "${GEOSUB_TIMER_STATE_FILE:-}" ]]; then
    if node - "$GEOSUB_TIMER_STATE_FILE" "$timer" <<'JS'
const fs=require('fs'),{spawnSync}=require('child_process');
const [file,timer]=process.argv.slice(2), expected=JSON.parse(fs.readFileSync(file))[timer];
if(!expected)process.exit(1);
const active=spawnSync('systemctl',['is-active','--quiet',timer]).status===0;
const enabled=spawnSync('systemctl',['is-enabled',timer],{encoding:'utf8'}).stdout.trim();
process.exit(active===expected.active&&enabled===expected.enabled?0:1);
JS
    then pass "timer state preserved: $timer"; else fail "timer state differs: $timer"; fi
    return
  fi

  if ! command -v systemctl >/dev/null 2>&1; then
    warn "systemctl not available; skipped $timer"
    return
  fi

  if systemctl is-enabled --quiet "$timer"; then
    pass "systemd enabled: $timer"
  else
    fail "systemd not enabled: $timer"
  fi

  if systemctl is-active --quiet "$timer"; then
    pass "systemd active: $timer"
  else
    fail "systemd inactive: $timer"
  fi
}

check_unit_not_failed() {
  local unit="$1"

  if ! command -v systemctl >/dev/null 2>&1; then
    warn "systemctl not available; skipped $unit failure state"
    return
  fi

  if systemctl is-failed --quiet "$unit"; then
    fail "systemd failed: $unit"
  else
    pass "systemd not failed: $unit"
  fi
}

printf 'GeoSub post-deploy check\n'
printf 'env=%s\n' "$ENV_FILE"
printf 'database=%s/%s\n\n' "$DB_CONTAINER" "$DB_NAME"

if [[ -f "$ENV_FILE" ]]; then
  pass "environment file loaded"
else
  warn "environment file not found: $ENV_FILE"
fi

check_required_path "backend directory" "$BACKEND_DIR"
check_required_path "frontend directory" "$FRONTEND_DIR"
check_required_path "product logo storage" "$LOGO_STORAGE_DIR"
check_required_path "database backup directory" "$BACKUP_DIR"

if sudo -u geosub test -w "$LOGO_STORAGE_DIR"; then
  pass "product logo storage writable by geosub"
else
  fail "product logo storage is not writable by geosub: $LOGO_STORAGE_DIR"
fi

if geosub_db_ready; then
  pass "database transport ready"
else
  fail "database transport unavailable"
fi


if (( failures == 0 )); then
  db_name="$(psql_scalar "SELECT current_database();")"
  pass "database reachable: $db_name"

  for table in \
    geosub_schema_migrations \
    products \
    plans \
    countries \
    exchange_rates \
    exchange_rate_sync_runs \
    system_task_runs \
    data_quality_repair_cycles \
    operational_recovery_cycles \
    collector_jobs \
    collector_job_runs \
    price_observations \
    region_prices \
    site_settings; do
    check_table "$table"
  done
  check_table "admin_login_attempts"
  check_relation "latest_exchange_rates"

  backfill_registry="$(psql_scalar "SELECT CASE WHEN to_regclass('public.geosub_backfill_migrations') IS NULL THEN 'pending' ELSE 'present' END;")"
  if [[ "$backfill_registry" == "present" ]]; then
    pass "optional backfill registry present"
  else
    pass "optional backfill registry not initialized; backfills remain operator-controlled"
  fi

  migration_manifest="$BACKEND_DIR/scripts/migration-manifest.cjs"
  if manifest_summary="$(node "$migration_manifest" validate --frontend-dir="$FRONTEND_DIR" 2>&1)"; then
    pass "$manifest_summary"
    legacy_baseline_ready=0
    baseline_cutover_checksum="$(registered_migration_checksum "sql/063_system_task_runs.sql")"
    if [[ -n "$baseline_cutover_checksum" ]]; then
      baseline_guards="$(psql_scalar "SELECT to_regclass('public.products') IS NOT NULL AND to_regclass('public.collector_jobs') IS NOT NULL AND to_regprocedure('queue_app_store_coverage_gap_rechecks(integer,integer,integer)') IS NOT NULL;")"
      if [[ "$baseline_guards" == "t" ]]; then
        legacy_baseline_ready=1
      else
        fail "legacy migration baseline guards are incomplete"
      fi
    fi

    mapfile -t schema_entries < <(
      node "$migration_manifest" entries schema --frontend-dir="$FRONTEND_DIR"
    )
    for entry in "${schema_entries[@]}"; do
      IFS=$'\t' read -r migration legacy_migration legacy_checksums is_baseline <<<"$entry"
      check_schema_migration_entry "$migration" "$legacy_migration" "$legacy_checksums" "$is_baseline"
    done

    mapfile -t prisma_migrations < <(
      node "$migration_manifest" list prisma --frontend-dir="$FRONTEND_DIR"
    )
    for migration in "${prisma_migrations[@]}"; do
      check_prisma_migration "$migration"
    done
  else
    fail "migration manifest invalid: $manifest_summary"
  fi

  auto_review_lock="$(psql_scalar "SELECT CASE WHEN pg_get_functiondef('run_app_store_stability_auto_review(boolean,integer,integer,integer)'::regprocedure) LIKE '%pg_advisory_xact_lock%' THEN 'ok' ELSE 'missing' END;")"
  if [[ "$auto_review_lock" == "ok" ]]; then
    pass "App Store auto-review serialization lock"
  else
    fail "App Store auto-review serialization lock missing"
  fi

  for index_name in \
    "collector_jobs_admin_queue_idx" \
    "collector_job_runs_started_idx" \
    "collector_job_runs_product_started_idx" \
    "collector_job_runs_running_started_idx" \
    "collector_jobs_coverage_refresh_product_idx" \
    "collector_jobs_anomaly_watch_product_idx" \
    "data_quality_repair_cycles_created_idx" \
    "operational_recovery_cycles_created_idx" \
    "collector_job_runs_one_running_per_job_idx" \
    "system_task_runs_task_started_idx" \
    "system_task_runs_status_started_idx" \
    "system_task_runs_running_started_idx"; do
    check_index "$index_name"
  done
  check_index "uniq_seo_meta_product_plan_locale"

  product_seo_gap_count="$(psql_scalar "WITH required_locales(locale) AS (VALUES ('zh'::locale), ('en'::locale)), published_products AS (SELECT id FROM products WHERE status = 'published'::publish_status AND category IN ('ai'::product_category, 'streaming'::product_category)), expected AS (SELECT product.id, locale.locale FROM published_products product CROSS JOIN required_locales locale) SELECT COUNT(*) FROM expected LEFT JOIN seo_meta seo ON seo.product_id = expected.id AND seo.plan_id IS NULL AND seo.article_id IS NULL AND seo.category_id IS NULL AND seo.locale = expected.locale AND seo.status = 'published'::publish_status AND LENGTH(BTRIM(seo.title)) BETWEEN 10 AND 65 AND LENGTH(BTRIM(COALESCE(seo.description, ''))) BETWEEN 70 AND 180 AND LENGTH(BTRIM(COALESCE(seo.h1, ''))) >= 10 AND NULLIF(BTRIM(COALESCE(seo.canonical_url, '')), '') IS NOT NULL WHERE seo.id IS NULL;")"
  if [[ "$product_seo_gap_count" == "0" ]]; then
    pass "all published pricing products have complete zh/en SEO metadata"
  else
    fail "published pricing product SEO gaps: $product_seo_gap_count"
  fi

  product_seo_trigger="$(psql_scalar "SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_products_ensure_published_seo' AND NOT tgisinternal) THEN 'ok' ELSE 'missing' END;")"
  if [[ "$product_seo_trigger" == "ok" ]]; then
    pass "published product SEO automation trigger"
  else
    fail "published product SEO automation trigger missing"
  fi

  constraint_def="$(psql_scalar "SELECT COALESCE((SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'collector_job_runs_status_check' LIMIT 1), 'missing');")"
  if [[ "$constraint_def" == *"running"* ]]; then
    pass "collector_job_runs status supports running"
  else
    fail "collector_job_runs status constraint does not support running"
  fi

  fx_state="$(psql_scalar "WITH required AS (SELECT regexp_split_to_table('${REQUIRED_EXCHANGE_RATE_QUOTES}', ',') AS quote_currency), latest_by_quote AS (SELECT DISTINCT ON (quote_currency) quote_currency, fetched_at FROM latest_exchange_rates WHERE base_currency = 'USD' ORDER BY quote_currency, fetched_at DESC, rate_date DESC), summary AS (SELECT COUNT(*)::int AS required_count, COUNT(latest.quote_currency)::int AS available_count, COUNT(latest.quote_currency) FILTER (WHERE latest.fetched_at >= NOW() - ('${MAX_EXCHANGE_RATE_AGE_HOURS} hours')::interval)::int AS fresh_count, MIN(latest.fetched_at) AS oldest_fetched_at, STRING_AGG(required.quote_currency, ',' ORDER BY required.quote_currency) FILTER (WHERE latest.quote_currency IS NULL) AS missing_quotes, STRING_AGG(required.quote_currency, ',' ORDER BY required.quote_currency) FILTER (WHERE latest.quote_currency IS NOT NULL AND latest.fetched_at < NOW() - ('${MAX_EXCHANGE_RATE_AGE_HOURS} hours')::interval) AS stale_quotes FROM required LEFT JOIN latest_by_quote latest ON latest.quote_currency = required.quote_currency) SELECT CASE WHEN available_count < required_count THEN 'missing' WHEN fresh_count < required_count THEN 'stale' ELSE 'ok' END || '|' || required_count || '|' || available_count || '|' || fresh_count || '|' || COALESCE(oldest_fetched_at::text, '') || '|' || COALESCE(missing_quotes, '') || '|' || COALESCE(stale_quotes, '') FROM summary;")"
  IFS='|' read -r fx_status fx_required fx_available fx_fresh fx_oldest fx_missing fx_stale <<< "$fx_state"
  case "$fx_status" in
    ok)
      pass "required USD exchange rates fresh: $fx_fresh/$fx_required, oldest $fx_oldest"
      ;;
    stale)
      fail "required USD exchange rates stale: $fx_fresh/$fx_required fresh; stale=$fx_stale"
      ;;
    *)
      fail "required USD exchange rates missing: $fx_available/$fx_required available; missing=$fx_missing"
      ;;
  esac

  stale_running="$(psql_scalar "SELECT COUNT(*) FROM collector_job_runs run
    WHERE run.status = 'running' AND CASE
        WHEN run.raw_payload ->> 'state' = 'queued_from_admin'
          THEN COALESCE(run.raw_payload ->> 'dispatch_mode', 'spawn') <> 'queue'
            AND run.started_at < NOW() - INTERVAL '3 minutes'
        WHEN run.raw_payload ->> 'state' = 'worker_claimed'
          THEN COALESCE(CASE WHEN pg_input_is_valid(run.raw_payload ->> 'worker_claimed_at', 'timestamptz')
            THEN (run.raw_payload ->> 'worker_claimed_at')::timestamptz END, run.started_at)
            < NOW() - INTERVAL '3 minutes'
        ELSE COALESCE(CASE WHEN pg_input_is_valid(run.raw_payload ->> 'runner_started_at', 'timestamptz')
          THEN (run.raw_payload ->> 'runner_started_at')::timestamptz END, run.started_at)
          < NOW() - INTERVAL '20 minutes'
      END;")"
  if [[ "$stale_running" == "0" ]]; then
    pass "no stale running collector runs"
  else
    fail "stale running collector runs: $stale_running"
  fi

  stale_system_tasks="$(psql_scalar "SELECT COUNT(*) FROM system_task_runs WHERE status = 'running' AND started_at < NOW() - INTERVAL '6 hours';")"
  if [[ "$stale_system_tasks" == "0" ]]; then
    pass "no stale running system tasks"
  else
    fail "stale running system tasks: $stale_system_tasks"
  fi

  collector_summary="$(psql_scalar "SELECT COUNT(*)::text || '|' || COUNT(*) FILTER (WHERE status = 'active')::text || '|' || COUNT(*) FILTER (WHERE status = 'active' AND (next_run_at IS NULL OR next_run_at <= NOW()))::text FROM collector_jobs;")"
  IFS='|' read -r collector_total collector_active collector_due <<< "$collector_summary"
  if [[ "${collector_total:-0}" == "0" ]]; then
    warn "no collector jobs configured"
  else
    pass "collector jobs total=$collector_total active=$collector_active due=$collector_due"
  fi

  coverage_policy_count="$(psql_scalar "SELECT CARDINALITY(default_app_store_country_codes());")"
  if [[ "$coverage_policy_count" == "39" ]]; then
    pass "App Store coverage policy has 39 default countries"
  else
    fail "App Store coverage policy country count is ${coverage_policy_count:-missing}, expected 39"
  fi

  coverage_refresh_duplicates="$(psql_scalar "SELECT COUNT(*) FROM (SELECT product_id FROM collector_jobs WHERE schedule = 'coverage_refresh' AND status <> 'archived' GROUP BY product_id HAVING COUNT(*) > 1) duplicate_jobs;")"
  if [[ "$coverage_refresh_duplicates" == "0" ]]; then
    pass "no duplicate product-level coverage refresh jobs"
  else
    fail "duplicate product-level coverage refresh jobs: $coverage_refresh_duplicates"
  fi

  exhausted_coverage_jobs="$(psql_scalar "SELECT COUNT(*) FROM collector_jobs WHERE schedule = 'coverage_refresh' AND status = 'active' AND COALESCE((job_config ->> 'coverage_success_count')::integer, 0) >= 3;")"
  if [[ "$exhausted_coverage_jobs" == "0" ]]; then
    pass "no exhausted coverage refresh jobs remain active"
  else
    fail "exhausted coverage refresh jobs still active: $exhausted_coverage_jobs"
  fi

  anomaly_refresh_duplicates="$(psql_scalar "SELECT COUNT(*) FROM (SELECT product_id FROM collector_jobs WHERE schedule = 'anomaly_watch' AND status <> 'archived' GROUP BY product_id HAVING COUNT(*) > 1) duplicate_jobs;")"
  if [[ "$anomaly_refresh_duplicates" == "0" ]]; then
    pass "no duplicate product-level anomaly refresh jobs"
  else
    fail "duplicate product-level anomaly refresh jobs: $anomaly_refresh_duplicates"
  fi

  exhausted_anomaly_jobs="$(psql_scalar "SELECT COUNT(*) FROM collector_jobs WHERE schedule = 'anomaly_watch' AND status = 'active' AND COALESCE((job_config ->> 'anomaly_success_count')::integer, 0) >= 3;")"
  if [[ "$exhausted_anomaly_jobs" == "0" ]]; then
    pass "no exhausted anomaly refresh jobs remain active"
  else
    fail "exhausted anomaly refresh jobs still active: $exhausted_anomaly_jobs"
  fi

  latest_collector_run="$(psql_scalar "SELECT COALESCE(MAX(started_at)::text, 'missing') FROM collector_job_runs;")"
  if [[ "$latest_collector_run" == "missing" ]]; then
    warn "no collector run history yet"
  else
    pass "latest collector run: $latest_collector_run"
  fi

  data_summary="$(psql_scalar "SELECT (SELECT COUNT(*) FROM products)::text || '|' || (SELECT COUNT(*) FROM region_prices WHERE status = 'published')::text || '|' || (SELECT COUNT(*) FROM price_observations WHERE status = 'pending')::text;")"
  IFS='|' read -r products_count published_prices pending_observations <<< "$data_summary"
  pass "data summary products=$products_count published_prices=$published_prices pending_observations=$pending_observations"

  app_store_product_gaps="$(psql_scalar "WITH tracked AS (SELECT DISTINCT products.id, products.slug FROM products JOIN collector_jobs ON collector_jobs.product_id = products.id WHERE products.status = 'published' AND collector_jobs.status = 'active' AND collector_jobs.job_config ->> 'collector_kind' = 'app_store'), coverage AS (SELECT tracked.slug, COUNT(region_prices.id) FILTER (WHERE region_prices.status = 'published' AND region_prices.billing_platform = 'ios' AND region_prices.price_usd IS NOT NULL) AS published_prices FROM tracked LEFT JOIN region_prices ON region_prices.product_id = tracked.id GROUP BY tracked.slug) SELECT COUNT(*) FROM coverage WHERE published_prices = 0;")"
  if [[ "$app_store_product_gaps" == "0" ]]; then
    pass "all published App Store products have published coverage"
  else
    fail "published App Store products missing published prices: $app_store_product_gaps"
  fi

  app_store_products_without_recent_success="$(psql_scalar "WITH tracked AS (SELECT DISTINCT products.id FROM products JOIN collector_jobs ON collector_jobs.product_id = products.id WHERE products.status = 'published' AND collector_jobs.status = 'active' AND collector_jobs.job_config ->> 'collector_kind' = 'app_store') SELECT COUNT(*) FROM tracked WHERE NOT EXISTS (SELECT 1 FROM collector_job_runs runs WHERE runs.product_id = tracked.id AND runs.collector_kind = 'app_store' AND runs.status = 'succeeded' AND runs.started_at >= NOW() - ('${MAX_APP_STORE_PRODUCT_RUN_AGE_DAYS} days')::interval);")"
  if [[ "$app_store_products_without_recent_success" == "0" ]]; then
    pass "all published App Store products collected within ${MAX_APP_STORE_PRODUCT_RUN_AGE_DAYS} days"
  else
    fail "published App Store products without a recent successful collection: $app_store_products_without_recent_success"
  fi

  low_published_prices="$(psql_scalar "SELECT COUNT(*) FROM region_prices WHERE status = 'published' AND billing_platform = 'ios' AND price_usd IS NOT NULL AND price_usd < ${MIN_PUBLISHED_SUBSCRIPTION_USD};")"
  if [[ "$low_published_prices" == "0" ]]; then
    pass "no sub-dollar published App Store subscription prices"
  else
    fail "sub-dollar published App Store prices: $low_published_prices"
  fi

  published_outliers="$(psql_scalar "WITH published AS (SELECT rp.* FROM region_prices rp WHERE rp.status = 'published' AND rp.billing_platform = 'ios' AND rp.price_usd IS NOT NULL AND rp.price_usd >= ${MIN_PUBLISHED_SUBSCRIPTION_USD}), stats AS (SELECT product_id, plan_id, percentile_cont(0.5) WITHIN GROUP (ORDER BY price_usd)::numeric AS median_usd, COUNT(*) AS region_count FROM published GROUP BY product_id, plan_id HAVING COUNT(*) >= 8) SELECT COUNT(*) FROM published JOIN stats ON stats.product_id = published.product_id AND stats.plan_id = published.plan_id WHERE published.price_usd < stats.median_usd * 0.2 OR published.price_usd > stats.median_usd * 3.5;")"
  if [[ "$published_outliers" == "0" ]]; then
    pass "no extreme published App Store price outliers"
  else
    fail "extreme published App Store price outliers: $published_outliers"
  fi

  stale_published_prices="$(psql_scalar "SELECT COUNT(*) FROM region_prices WHERE status = 'published' AND billing_platform = 'ios' AND price_usd IS NOT NULL AND last_checked_at < NOW() - ('${MAX_PUBLISHED_PRICE_AGE_DAYS} days')::interval;")"
  if [[ "$stale_published_prices" == "0" ]]; then
    pass "no published App Store prices older than ${MAX_PUBLISHED_PRICE_AGE_DAYS} days"
  else
    warn "published App Store prices older than ${MAX_PUBLISHED_PRICE_AGE_DAYS} days: $stale_published_prices"
  fi

  unrefreshed_exact_local_prices="$(psql_scalar "WITH candidates AS (SELECT DISTINCT ON (published.id) published.id FROM region_prices published JOIN price_observations observation ON observation.product_id = published.product_id AND observation.plan_id = published.plan_id AND observation.country_id = published.country_id AND observation.billing_platform = published.billing_platform AND observation.price_type = published.price_type WHERE published.status = 'published' AND published.billing_platform = 'ios' AND observation.billing_platform = 'ios' AND (observation.status = 'pending' OR (observation.status = 'ignored' AND observation.raw_payload ->> 'auto_review_reason_code' = 'superseded_by_published_price')) AND COALESCE(observation.anomaly_flag, FALSE) = FALSE AND observation.observed_at > COALESCE(published.last_checked_at, '-infinity'::timestamptz) AND published.currency IS NOT DISTINCT FROM observation.currency AND published.local_price IS NOT DISTINCT FROM observation.raw_price AND observation.converted_usd IS NOT NULL AND observation.converted_usd >= ${MIN_PUBLISHED_SUBSCRIPTION_USD} ORDER BY published.id, observation.observed_at DESC, observation.created_at DESC) SELECT COUNT(*) FROM candidates;")"
  if [[ "$unrefreshed_exact_local_prices" == "0" ]]; then
    pass "no unrefreshed exact-local App Store prices"
  else
    fail "published App Store prices have newer exact-local observations: $unrefreshed_exact_local_prices"
  fi
fi

if sudo -u geosub bash -lc "set -a && source '$ENV_FILE' && set +a && export NODE_ENV=production GEOSUB_LOGO_STORAGE_DIR='$LOGO_STORAGE_DIR' && cd '$FRONTEND_DIR' && npm run check:logos"; then
  pass "all published product logos are cached locally"
else
  fail "published product logo cache is incomplete"
fi

if node "$(dirname "$0")/check-task-launch.mjs" --check; then
  pass "scheduled task launch interpreters and service-user readability"
else
  fail "scheduled task launch validation"
fi
for task in exchange-rate-sync price-pipeline collector-jobs discovery-scan analytics-aggregation operations-brief db-backup event-retention; do
  check_unit_not_failed "geosub-$task.service"
done
check_unit_active "${GEOSUB_WEB_SERVICE:-geosub-web.service}"
check_timer_enabled_active "geosub-exchange-rate-sync.timer"
check_timer_enabled_active "geosub-price-pipeline.timer"
check_timer_enabled_active "geosub-collector-jobs.timer"
check_unit_not_failed "geosub-collector-jobs.service"
check_timer_enabled_active "geosub-discovery-scan.timer"
check_timer_enabled_active "geosub-analytics-aggregation.timer"
check_timer_enabled_active "geosub-operations-brief.timer"
check_timer_enabled_active "geosub-db-backup.timer"
check_timer_enabled_active "geosub-event-retention.timer"

latest_backup="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${DB_NAME}_*.dump" -printf '%T@ %p\n' 2>/dev/null | sort -nr | sed -n '1p' | cut -d ' ' -f2-)"
if [[ -z "$latest_backup" ]]; then
  fail "no database backup found in $BACKUP_DIR"
else
  backup_age_seconds=$(( $(date +%s) - $(stat -c %Y "$latest_backup") ))
  backup_age_hours=$(( backup_age_seconds / 3600 ))

  if (( backup_age_hours <= MAX_BACKUP_AGE_HOURS )); then
    pass "latest database backup age: ${backup_age_hours}h"
  else
    fail "latest database backup is stale: ${backup_age_hours}h"
  fi

  if [[ -f "$latest_backup.sha256" ]] && sha256sum -c "$latest_backup.sha256" >/dev/null; then
    pass "latest database backup checksum"
  else
    fail "latest database backup checksum missing or invalid: $latest_backup"
  fi
fi

if command -v curl >/dev/null 2>&1; then
  if curl -fsS --max-time 10 "$WEB_HEALTH_URL" >/dev/null; then
    pass "web health URL reachable: $WEB_HEALTH_URL"
  else
    fail "web health URL failed: $WEB_HEALTH_URL"
  fi

  public_redirect_result="$(
    curl -LsS \
      --max-time 15 \
      --max-redirs 5 \
      -o /dev/null \
      -w '%{http_code} %{url_effective}' \
      "$PUBLIC_WWW_URL" || true
  )"
  public_redirect_status="${public_redirect_result%% *}"
  public_redirect_target="${public_redirect_result#* }"
  if [[ "$public_redirect_status" =~ ^2[0-9][0-9]$ ]] &&
     [[ "$public_redirect_target" == "$PUBLIC_SITE_URL"* ]] &&
     [[ "$public_redirect_target" != *"www.geosub.org"* ]]; then
    pass "public www URL resolves to canonical host: $public_redirect_target"
  else
    fail "public www canonical redirect failed: ${public_redirect_result:-no response}"
  fi

  public_pricing_headers="$(
    curl -fsSIL \
      --max-time 15 \
      --max-redirs 5 \
      "$PUBLIC_SITE_URL/zh/ai-pricing" || true
  )"
  public_pricing_cdn_cache_control="$(
    printf '%s\n' "$public_pricing_headers" |
      tr -d '\r' |
      grep -i '^cdn-cache-control:' |
      tail -n 1 || true
  )"
  if [[ "$public_pricing_cdn_cache_control" == *"s-maxage=300"* ]]; then
    pass "public pricing CDN cache policy: $public_pricing_cdn_cache_control"
  else
    fail "public pricing CDN cache policy missing or invalid: ${public_pricing_cdn_cache_control:-no header}"
  fi

  public_pricing_cf_cache_status="$(
    printf '%s\n' "$public_pricing_headers" |
      tr -d '\r' |
      grep -i '^cf-cache-status:' |
      tail -n 1 |
      cut -d ':' -f 2- |
      xargs || true
  )"
  case "${public_pricing_cf_cache_status^^}" in
    HIT|MISS|EXPIRED|STALE|UPDATING|REVALIDATED)
      pass "Cloudflare public pricing cache is eligible: $public_pricing_cf_cache_status"
      ;;
    *)
      warn "Cloudflare public pricing cache is not confirmed; status=${public_pricing_cf_cache_status:-missing}. Check deploy/cloudflare/public-pricing-cache-rule.md"
      ;;
  esac

  sitemap_content="$(curl -fsS --max-time 15 "$PUBLIC_SITE_URL/sitemap.xml" || true)"
  if [[ -z "$sitemap_content" ]]; then
    fail "public sitemap unavailable: $PUBLIC_SITE_URL/sitemap.xml"
  else
    sitemap_url_count="$(
      printf '%s' "$sitemap_content" |
        awk -F'<loc>' '{ count += NF - 1 } END { print count + 0 }'
    )"
    if (( sitemap_url_count >= MIN_SITEMAP_URLS && sitemap_url_count <= MAX_SITEMAP_URLS )); then
      pass "public sitemap URL budget: ${sitemap_url_count} (${MIN_SITEMAP_URLS}-${MAX_SITEMAP_URLS})"
    else
      fail "public sitemap URL count outside release range: ${sitemap_url_count} (${MIN_SITEMAP_URLS}-${MAX_SITEMAP_URLS})"
    fi

    required_sitemap_urls=(
      "$CANONICAL_SITE_URL/zh/ai-pricing/chatgpt"
      "$CANONICAL_SITE_URL/en/ai-pricing/chatgpt"
      "$CANONICAL_SITE_URL/zh/streaming-pricing/netflix"
    )
    for required_sitemap_url in "${required_sitemap_urls[@]}"; do
      # Consume the entire pipe: grep -q can close it early, making printf exit
      # with SIGPIPE and pipefail report a missing URL even when grep found it.
      if printf '%s' "$sitemap_content" | grep -F -- "<loc>${required_sitemap_url}</loc>" >/dev/null; then
        pass "public sitemap dynamic sentinel: $required_sitemap_url"
      else
        sitemap_check_status=("${PIPESTATUS[@]}")
        if (( sitemap_check_status[0] == 0 && sitemap_check_status[1] == 1 )); then
          fail "public sitemap missing dynamic sentinel: $required_sitemap_url"
        else
          fail "public sitemap sentinel check failed (producer=${sitemap_check_status[0]}, matcher=${sitemap_check_status[1]}): $required_sitemap_url"
        fi
      fi
    done

    # Only a known pre-2.51.0 target without a manifest lacks the Taiwan audit.
    # Unknown versions take the strict path. An empty legacy list permits zh/en only.
    tw_manifest="$FRONTEND_DIR/lib/zh-tw-plan-paths.json"
    tw_report='TW_PATHS=[]'
    if [[ ! -e "$tw_manifest" && ! -L "$tw_manifest" ]] && python3 - "$FRONTEND_DIR/package.json" <<'PYTHON'
import json, re, sys
try:
    with open(sys.argv[1]) as f:
        version = json.load(f)["version"]
    number = r"(0|[1-9][0-9]*)"
    identifiers = r"[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*"
    match = re.fullmatch(rf"{number}\.{number}\.{number}(?:-({identifiers}))?(?:\+{identifiers})?", version)
    if not match:
        sys.exit(1)
    core = tuple(map(int, match.group(1, 2, 3)))
    pre = match.group(4)
    if pre and any(re.fullmatch(r"0[0-9]+", part) for part in pre.split(".")):
        sys.exit(1)
    sys.exit(0 if core < (2, 51, 0) or (core == (2, 51, 0) and pre) else 1)
except (OSError, ValueError, TypeError, KeyError):
    sys.exit(1)
PYTHON
    then
      tw_manifest=''
    fi
    if [[ -n "$tw_manifest" ]] && ! tw_report="$(sudo -u geosub bash -lc "set -a && source '$ENV_FILE' && set +a && export NODE_ENV=production && cd '$FRONTEND_DIR' && npm run check:sitemap -- --emit-taiwan")"; then
      fail "public sitemap locale check failed (live Taiwan audit)"
    elif ! python3 - "$tw_manifest" "$CANONICAL_SITE_URL" "${tw_report##*$'\n'}" 3<<< "$sitemap_content" <<'PYTHON'
import json, os, re, sys, xml.etree.ElementTree as ET
try:
    allowed = []
    if sys.argv[1]:
        with open(sys.argv[1]) as f:
            manifest = json.load(f)
        allowed = manifest["paths"]
        plan = r"/zh-tw/ai-pricing/[a-z0-9]+(?:-[a-z0-9]+)*/[a-z0-9]+(?:-[a-z0-9]+)*"
        if (type(manifest["version"]) is not int or manifest["version"] != 1 or
                not isinstance(allowed, list) or len(allowed) > 6 or len(set(allowed)) != len(allowed) or
                not all(re.fullmatch(plan, path) for path in allowed)):
            sys.exit(1)
    report = sys.argv[3]
    live = json.loads(report[len("TW_PATHS="):])
    if (not report.startswith("TW_PATHS=") or not isinstance(live, list) or
            len(set(live)) != len(live) or not set(live).issubset(allowed)):
        sys.exit(1)
    root = ET.parse(os.fdopen(3))
    prefix = sys.argv[2] + "/"
    others = []
    for node in root.iter():
        if node.tag.split("}")[-1] != "loc":
            continue
        url = node.text or ""
        if not url.startswith(prefix):
            sys.exit(1)
        path = url[len(prefix)-1:]
        if path.split("/")[1] not in ("zh", "en"):
            others.append(path)
    sys.exit(0 if sorted(others) == sorted(live) else 1)
except (OSError, ValueError, TypeError, KeyError, ET.ParseError):
    sys.exit(1)
PYTHON
    then
      fail "public sitemap contains staged locale URLs or mismatched Taiwan eligibility"
    elif printf '%s' "$sitemap_content" |
      grep -E -- '<loc>https://geosub\.org/(ja|ko|es|tr|ar|fr|it|de|pt)(/|<)' >/dev/null; then
      fail "public sitemap contains staged locale URLs"
    else
      sitemap_check_status=("${PIPESTATUS[@]}")
      if (( sitemap_check_status[0] == 0 && sitemap_check_status[1] == 1 )); then
        pass "public sitemap excludes staged locale URLs"
      else
        fail "public sitemap locale check failed (producer=${sitemap_check_status[0]}, matcher=${sitemap_check_status[1]})"
      fi
    fi

    if printf '%s' "$sitemap_content" | grep -E -- '<loc>[^<]*\?' >/dev/null; then
      fail "public sitemap contains query-string URLs"
    else
      sitemap_check_status=("${PIPESTATUS[@]}")
      if (( sitemap_check_status[0] == 0 && sitemap_check_status[1] == 1 )); then
        pass "public sitemap contains canonical path URLs only"
      else
        fail "public sitemap query-string check failed (producer=${sitemap_check_status[0]}, matcher=${sitemap_check_status[1]})"
      fi
    fi

    sitemap_urls="$(
      printf '%s' "$sitemap_content" |
        grep -oE '<loc>[^<]+</loc>' |
        sed -e 's#<loc>##' -e 's#</loc>##' || true
    )"
    # Probe the candidate origin, never the production host embedded in its sitemap.
    probe_urls=""
    while IFS= read -r sitemap_url; do
      [[ -z "$sitemap_url" ]] && continue
      if [[ "$sitemap_url" != "$CANONICAL_SITE_URL/"* ]]; then
        fail "sitemap URL is outside configured canonical origin"
      else
        probe_urls+="$PUBLIC_SITE_URL${sitemap_url#"$CANONICAL_SITE_URL"}"$'\n'
      fi
    done <<< "$sitemap_urls"
    sitemap_route_failures="$(
      printf '%s\n' "$probe_urls" |
        sed '/^[[:space:]]*$/d' |
        xargs -r -n 1 -P 4 sh -c '
          status="$(curl -sS --retry 2 --retry-all-errors --retry-delay 1 --max-time 25 -o /dev/null -w "%{http_code}" "$1" || true)"
          if [ "$status" != "200" ]; then
            printf "%s %s\n" "${status:-000}" "$1"
          fi
        ' sh
    )"
    if [[ -z "$sitemap_route_failures" ]]; then
      pass "every public sitemap URL returns direct HTTP 200"
    else
      fail "public sitemap contains non-200 or redirecting URLs: $(printf '%s' "$sitemap_route_failures" | head -n 5 | tr '\n' ';')"
    fi
  fi
else
  warn "curl not available; skipped web health URL"
  warn "curl not available; skipped public canonical and sitemap checks"
fi

printf '\nPost-deploy check finished: failures=%s warnings=%s\n' "$failures" "$warnings"
if (( failures > 0 )); then
  exit 1
fi
