param(
  [int]$Limit = 5,
  [string]$JobId,
  [string]$CollectorKind,
  [string]$ProductSlug,
  [string[]]$CountryCodes,
  [switch]$PrimarySourceOnly,
  [string]$ContainerName = "geosub-postgres",
  [string]$DbName = "geosub_app",
  [string]$DbUser = "geosub_admin",
  [string[]]$DefaultCountryCodes = @("DEFAULT"),
  [string]$ChromePath = $env:CHROME_PATH,
  [string]$RunId,
  [switch]$DryRun,
  [switch]$Force,
  [switch]$SkipAutoReview,
  [switch]$GamePromoRechecks
)

$ErrorActionPreference = "Stop"

if ($CountryCodes.Count -gt 0) {
  $CountryCodes = @($CountryCodes | ForEach-Object { $_ -split '[,\s]+' } |
    Where-Object { $_ } | ForEach-Object { $_.ToUpperInvariant() } | Select-Object -Unique)
  if (@($CountryCodes | Where-Object { $_ -notmatch '^(ALL|DEFAULT|[A-Z]{2})$' }).Count -gt 0 -or
      ($CountryCodes.Count -gt 1 -and @($CountryCodes | Where-Object { $_ -in @('ALL','DEFAULT') }).Count -gt 0)) {
    throw "CountryCodes must be ISO country codes, ALL, or DEFAULT without mixed scopes."
  }
}

$utf8Encoding = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = $utf8Encoding
[Console]::OutputEncoding = $utf8Encoding
$OutputEncoding = $utf8Encoding

function Quote-SqlString {
  param([AllowNull()][string]$Value)

  if ($null -eq $Value) {
    return "NULL"
  }

  return "'" + $Value.Replace("'", "''") + "'"
}

function Quote-SqlJson {
  param([object]$Value)

  $json = $Value | ConvertTo-Json -Depth 20 -Compress
  return (Quote-SqlString $json) + "::jsonb"
}

function Invoke-Psql {
  param([string]$Sql)

  $nodeBridge = Join-Path $PSScriptRoot "db-query.mjs"
  if (Test-Path -LiteralPath $nodeBridge) {
    $nodeOutput = $Sql | node $nodeBridge --exec 2>&1
    $nodeExitCode = $LASTEXITCODE
    if ($nodeExitCode -eq 0) {
      return
    }
    if ($nodeExitCode -ne 78 -and $nodeExitCode -ne 79) {
      throw "direct database command failed with exit code $nodeExitCode. $($nodeOutput -join "`n")"
    }
  }

  $Sql | docker exec -i $ContainerName psql `
    -U $DbUser `
    -d $DbName `
    -v ON_ERROR_STOP=1 `
    -q | Out-Null

  if ($LASTEXITCODE -ne 0) {
    throw "psql command failed with exit code $LASTEXITCODE."
  }
}

function Invoke-PsqlJson {
  param([string]$Sql)

  $nodeBridge = Join-Path $PSScriptRoot "db-query.mjs"
  if (Test-Path -LiteralPath $nodeBridge) {
    $nodeOutput = $Sql | node $nodeBridge --json 2>&1
    $nodeExitCode = $LASTEXITCODE
    if ($nodeExitCode -eq 0) {
      $nodeText = ($nodeOutput -join "").Trim()
      if ([string]::IsNullOrWhiteSpace($nodeText)) {
        return $null
      }
      return $nodeText | ConvertFrom-Json
    }
    if ($nodeExitCode -ne 78 -and $nodeExitCode -ne 79) {
      throw "direct database json query failed with exit code $nodeExitCode. $($nodeOutput -join "`n")"
    }
  }

  $result = $Sql | docker exec -i $ContainerName psql `
    -U $DbUser `
    -d $DbName `
    -v ON_ERROR_STOP=1 `
    -q `
    -t `
    -A

  $text = ($result -join "").Trim()
  if ([string]::IsNullOrWhiteSpace($text)) {
    return $null
  }

  return $text | ConvertFrom-Json
}

function Get-DueJobs {
  $forceSql = if ($Force) { "TRUE" } else { "FALSE" }
  $jobFilterSql = if ([string]::IsNullOrWhiteSpace($JobId)) {
    ""
  } else {
    "AND job.id = $(Quote-SqlString $JobId)::uuid"
  }
  $collectorKindFilterSql = if ([string]::IsNullOrWhiteSpace($CollectorKind)) {
    ""
  } else {
    "AND COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = $(Quote-SqlString $CollectorKind)"
  }
  $productFilterSql = if ([string]::IsNullOrWhiteSpace($ProductSlug)) { "" } else {
    "AND product.slug = $(Quote-SqlString $ProductSlug)"
  }
  $primarySourceFilterSql = if ($PrimarySourceOnly) {
    "AND job.schedule NOT IN ('anomaly_watch', 'stale_refresh', 'coverage_refresh')"
  } else { "" }
  $currentRunFilterSql = if ([string]::IsNullOrWhiteSpace($RunId)) {
    ""
  } else {
    "AND running_run.id <> $(Quote-SqlString $RunId)::uuid"
  }

  $jobs = Invoke-PsqlJson @"
WITH due_jobs AS (
  SELECT
    job.id,
    job.product_id,
    job.source_id,
    job.job_type,
    job.schedule,
    job.status,
    job.next_run_at,
    job.error_count,
    job.last_error,
    job.job_config,
    product.slug AS product_slug,
    product.name AS product_name,
    product.category::text AS product_category,
    source.type::text AS source_type,
    source.base_url AS source_url,
    COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') AS collector_kind_key,
    NOT $forceSql AND job.job_type = 'streaming_pricing'
      AND job.job_config ->> 'collector_kind' = 'pricing_page'
      AND job.job_config ->> 'official_web_source_key' = product.slug
      AND job.job_config ->> 'interval_hours' = '12'
      AND NULLIF(job.job_config ->> 'automatic_review_rule', '') IS NOT NULL AS stability_sample,
    -- After the health monitor's two-hour grace period, age outranks priority.
    -- Never-run jobs age from creation. Explicit forced runs keep the old order.
    ROW_NUMBER() OVER (
      ORDER BY CASE WHEN NOT $forceSql AND COALESCE(job.next_run_at, job.created_at) < NOW() - INTERVAL '2 hours'
                    THEN COALESCE(job.next_run_at, job.created_at) END NULLS LAST,
               job.priority DESC, job.next_run_at NULLS FIRST, job.created_at, job.id
    ) AS due_rank
  FROM collector_jobs job
  JOIN products product ON product.id = job.product_id
  LEFT JOIN price_sources source ON source.id = job.source_id
  WHERE job.status = 'active'
    AND (
      job.job_type IN ('ai_pricing', 'streaming_pricing')
      OR (
        job.job_type = 'price_check'
        AND COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'official_site'
      )
      OR (
        job.job_type = 'price_check' AND product.category = 'game'
        AND job.job_config ->> 'collector_kind' = 'pricing_page'
        AND job.job_config ->> 'official_web_source_key' IN ('playstation-store','xbox-store')
      )
      OR (
        job.job_type = 'price_check' AND product.category = 'software'
        AND COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
      )
    )
    $jobFilterSql
    $collectorKindFilterSql
    $productFilterSql
    $primarySourceFilterSql
    AND (
      $forceSql
      OR job.next_run_at IS NULL
      OR job.next_run_at <= NOW()
    )
    AND NOT EXISTS (
      SELECT 1
      FROM collector_job_runs running_run
      WHERE running_run.job_id = job.id
        AND running_run.status = 'running'
        $currentRunFilterSql
    )
), ranked_jobs AS (
  SELECT job.*,
    ROW_NUMBER() OVER (
      PARTITION BY job.product_id, job.collector_kind_key,
        CASE WHEN job.product_category = 'game' THEN job.job_config ->> 'official_web_source_key' END
      ORDER BY job.due_rank
    ) AS product_kind_rank
  FROM due_jobs job
)
SELECT COALESCE(json_agg(row_to_json(j)), '[]'::json)
FROM (
  SELECT
    id,
    product_id,
    source_id,
    job_type,
    schedule,
    status,
    next_run_at,
    error_count,
    last_error,
    COALESCE(job_config, '{}'::jsonb) || jsonb_build_object('collector_kind', collector_kind_key) AS job_config,
    product_slug,
    product_name,
    product_category,
    source_type,
    source_url
  FROM ranked_jobs
  WHERE product_kind_rank = 1
  -- Guarantee one eligible 12h sample after deduplication. All other slots
  -- follow the same fair order, including when no sample is due.
  ORDER BY (due_rank = MIN(due_rank) FILTER (WHERE stability_sample) OVER ()) DESC, due_rank
  LIMIT $Limit
) j;
"@

  if ($null -eq $jobs) {
    return @()
  }

  return @($jobs | Where-Object { $_ -and $_.id })
}

function Get-ConfigValue {
  param([object]$Config, [string]$Name, [AllowNull()][string]$Fallback = $null)

  if ($Config -and $Config.PSObject.Properties.Name -contains $Name) {
    $value = $Config.$Name
    if ($null -ne $value -and ![string]::IsNullOrWhiteSpace([string]$value)) {
      return [string]$value
    }
  }

  return $Fallback
}

function Get-CountryCodes {
  param([object]$Config)

  $operationalState = Get-ConfigValue -Config $Config -Name "operational_state"
  if (
    $operationalState -in @("app_store_partial_retry", "app_store_transient_retry") -and
    $Config -and
    $Config.PSObject.Properties.Name -contains "retry_country_codes" -and
    $Config.retry_country_codes
  ) {
    return @($Config.retry_country_codes | ForEach-Object { [string]$_ })
  }

  if ($script:CountryCodes.Count -gt 0) { return @($script:CountryCodes) }

  if ($Config -and $Config.PSObject.Properties.Name -contains "country_codes" -and $Config.country_codes) {
    return @($Config.country_codes | ForEach-Object { [string]$_ })
  }

  return @($DefaultCountryCodes)
}

function Get-CollectionResultFromText {
  param([AllowNull()][string]$Text)

  if ([string]::IsNullOrWhiteSpace($Text)) {
    return $null
  }

  $match = [regex]::Match($Text, '(?m)^GEOSUB_COLLECTION_RESULT=(?<json>\{.+\})\s*$')
  if (!$match.Success) {
    return $null
  }

  try {
    return $match.Groups["json"].Value | ConvertFrom-Json
  } catch {
    return $null
  }
}

function Get-NextRunSql {
  param([object]$Job, [string]$Status)

  if ($Status -eq "failed") {
    return "NOW() + INTERVAL '6 hours'"
  }

  $schedule = if (![string]::IsNullOrWhiteSpace([string]$Job.schedule)) {
    [string]$Job.schedule
  } else {
    Get-ConfigValue -Config $Job.job_config -Name "schedule_strategy" -Fallback "daily_light"
  }

  $intervalHours = Get-ConfigValue -Config $Job.job_config -Name "interval_hours"
  if (![string]::IsNullOrWhiteSpace($intervalHours)) {
    $parsed = 0
    if ([int]::TryParse($intervalHours, [ref]$parsed) -and $parsed -gt 0 -and $parsed -le 720) {
      return "NOW() + INTERVAL '$parsed hours'"
    }
  }

  switch ($schedule) {
    "anomaly_watch" { return "NOW() + INTERVAL '6 hours'" }
    "weekly_full" { return "NOW() + INTERVAL '7 days'" }
    "monthly_audit" { return "NOW() + INTERVAL '30 days'" }
    "daily_light" { return "NOW() + INTERVAL '24 hours'" }
    "daily" { return "NOW() + INTERVAL '24 hours'" }
    default { return "NOW() + INTERVAL '24 hours'" }
  }
}

function Get-FailureNextRunSql {
  param([int]$Attempt)

  switch ($Attempt) {
    1 { return "NOW() + INTERVAL '30 minutes'" }
    2 { return "NOW() + INTERVAL '2 hours'" }
    default { return "NOW() + INTERVAL '6 hours'" }
  }
}

function Test-PermanentCollectorFailure {
  param([object]$Job, [object]$Result)

  $kind = Get-ConfigValue -Config $Job.job_config -Name "collector_kind" -Fallback "unknown"
  $errorText = [string]$Result.Error
  $unsupported = $Result.RawPayload -and $Result.RawPayload.unsupported

  if ($unsupported -or $kind -notin @("app_store", "google_play", "pricing_page", "official_site")) {
    return $true
  }

  if ($kind -eq "app_store" -and [string]::IsNullOrWhiteSpace((Get-ConfigValue -Config $Job.job_config -Name "app_store_id"))) {
    return $true
  }

  if ($kind -eq "google_play" -and [string]::IsNullOrWhiteSpace((Get-ConfigValue -Config $Job.job_config -Name "google_play_package"))) {
    return $true
  }

  return $errorText -match "missing (app_store_id|google_play_package|url/base_url)|missing_canonical_(product|plans|countries)|canonical_(country_currency|plan_billing_cycle)_mismatch|Collector identity mismatch|No collector is implemented"
}

function Invoke-OperationalRecovery {
  if ($DryRun) {
    return
  }

  try {
    Invoke-Psql @"
SELECT *
FROM run_operational_recovery_cycle('collector_runner');
"@
  } catch {
    Write-Host "Operational recovery cycle failed: $($_.Exception.Message)"
    throw
  }
}

function Repair-ResolvedSharedSpecFailures {
  if ($DryRun) {
    return
  }

  $specPath = Join-Path (Split-Path $PSScriptRoot -Parent) "data/product-plan-specs.json"
  try {
    Get-Content -LiteralPath $specPath -Raw -Encoding UTF8 | ConvertFrom-Json | Out-Null
  } catch {
    throw "Product plan specification JSON is invalid. $($_.Exception.Message)"
  }

  Invoke-Psql @"
WITH repaired_jobs AS (
  UPDATE collector_jobs
  SET
    status = 'active',
    next_run_at = NOW(),
    error_count = 0,
    last_error = NULL,
    job_config = COALESCE(job_config, '{}'::jsonb)
      - 'operational_state'
      - 'operational_note'
      - 'retry_attempt'
      - 'last_failure_at'
      - 'last_recovered_at',
    updated_at = NOW()
  WHERE status = 'failed'
    AND job_config ->> 'operational_state' = 'retry_exhausted'
    AND (
      last_error ILIKE 'Invalid array passed in%'
      OR last_error ILIKE '%ConvertFrom-Json%'
      OR last_error ILIKE '%product plan specification JSON is invalid%'
    )
  RETURNING id
), repaired_count AS (
  SELECT COUNT(*)::int AS count
  FROM repaired_jobs
)
INSERT INTO operational_recovery_cycles (
  trigger_kind,
  transient_jobs_requeued,
  details
)
SELECT
  'shared_spec_repaired',
  repaired_count.count,
  jsonb_build_object('reason', 'shared_product_plan_spec_validated')
FROM repaired_count
WHERE repaired_count.count > 0;
"@
}

function Repair-RetryExhaustedAppStoreTransientFailures {
  if ($DryRun) {
    return
  }

  Invoke-Psql @"
WITH recovered AS (
  UPDATE collector_jobs
  SET
    status = 'active',
    next_run_at = NOW(),
    error_count = 0,
    job_config = (COALESCE(job_config, '{}'::jsonb)
      - 'retry_attempt')
      || jsonb_build_object(
        'operational_state', 'app_store_transient_retry',
        'operational_note', 'Recovered after the App Store transient-failure policy was corrected.',
        'last_recovered_at', NOW()
      ),
    updated_at = NOW()
  WHERE status = 'failed'
    AND job_config ->> 'collector_kind' = 'app_store'
    AND job_config ->> 'operational_state' = 'retry_exhausted'
    AND last_error ILIKE '%Temporary storefront failures must be retried%'
  RETURNING id
)
INSERT INTO operational_recovery_cycles (
  trigger_kind,
  transient_jobs_requeued,
  details
)
SELECT
  'app_store_transient_policy_repaired',
  COUNT(*)::int,
  jsonb_build_object('reason', 'retry_exhausted_no_longer_quarantines_transient_storefront_failures')
FROM recovered
HAVING COUNT(*) > 0;
"@
}

function Queue-AppStoreRechecks {
  if ($DryRun) {
    return
  }

  try {
    Invoke-Psql @"
SELECT *
FROM run_data_quality_repair_cycle('collector_runner');
"@
  } catch {
    Write-Host "App Store recheck queue skipped: $($_.Exception.Message)"
  }
}

function Get-PlainTextFromHtml {
  param([AllowNull()][string]$Html)

  if ([string]::IsNullOrWhiteSpace($Html)) {
    return ""
  }

  $text = [regex]::Replace($Html, "(?is)<script\b[^>]*>.*?</script>", " ")
  $text = [regex]::Replace($text, "(?is)<style\b[^>]*>.*?</style>", " ")
  $text = [regex]::Replace($text, "(?is)<[^>]+>", " ")
  $text = [System.Net.WebUtility]::HtmlDecode($text)
  $text = [regex]::Replace($text, "\s+", " ").Trim()
  return $text
}

function Get-HtmlTitle {
  param([AllowNull()][string]$Html)

  if ([string]::IsNullOrWhiteSpace($Html)) {
    return $null
  }

  $match = [regex]::Match($Html, "(?is)<title[^>]*>(.*?)</title>")
  if (!$match.Success) {
    return $null
  }

  return ([System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value) -replace "\s+", " ").Trim()
}

function Get-MetaDescription {
  param([AllowNull()][string]$Html)

  if ([string]::IsNullOrWhiteSpace($Html)) {
    return $null
  }

  $match = [regex]::Match($Html, "(?is)<meta\s+[^>]*(?:name|property)=['""](?:description|og:description)['""][^>]*content=['""]([^'""]+)['""][^>]*>")
  if (!$match.Success) {
    $match = [regex]::Match($Html, "(?is)<meta\s+[^>]*content=['""]([^'""]+)['""][^>]*(?:name|property)=['""](?:description|og:description)['""][^>]*>")
  }
  if (!$match.Success) {
    return $null
  }

  return ([System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value) -replace "\s+", " ").Trim()
}

function Get-PriceHints {
  param([AllowNull()][string]$Text)

  if ([string]::IsNullOrWhiteSpace($Text)) {
    return @()
  }

  $patterns = @(
    "(?i)(?:US\$|CA\$|A\$|HK\$|NT\$|S\$|\$)\s?\d+(?:[.,]\d{1,2})?(?:\s?/(?:mo|month|monthly|yr|year|annually))?",
    "(?i)\d+(?:[.,]\d{1,2})?\s?(?:USD|CAD|AUD|EUR|GBP|JPY|INR|PHP|SGD|HKD)(?:\s?/(?:mo|month|monthly|yr|year|annually))?"
  )

  $seen = @{}
  $hints = New-Object System.Collections.Generic.List[string]

  foreach ($pattern in $patterns) {
    foreach ($match in [regex]::Matches($Text, $pattern)) {
      $value = ($match.Value -replace "\s+", " ").Trim()
      $key = $value.ToLowerInvariant()
      if (!$seen.ContainsKey($key)) {
        $seen[$key] = $true
        [void]$hints.Add($value)
      }
      if ($hints.Count -ge 20) {
        return @($hints)
      }
    }
  }

  return @($hints)
}

function Get-WebSnapshotDiagnosis {
  param(
    [AllowNull()][string]$Title,
    [AllowNull()][string]$FinalUrl,
    [AllowNull()][string]$Text,
    [object[]]$PriceHints,
    [bool]$AttemptPriceHints
  )

  $titleText = if ($Title) { $Title.ToLowerInvariant() } else { "" }
  $urlText = if ($FinalUrl) { $FinalUrl.ToLowerInvariant() } else { "" }
  $bodyText = if ($Text) { $Text.ToLowerInvariant() } else { "" }

  if (
    $urlText -match "accounts\.google\.com|/login|/signin|/auth" -or
    $titleText -match "sign in|log in|login" -or
    $bodyText -match "sign in to continue|log in to continue"
  ) {
    return "login_required"
  }

  if ($AttemptPriceHints -and (!$PriceHints -or $PriceHints.Count -eq 0)) {
    return "no_price_hints"
  }

  if ($AttemptPriceHints) {
    return "price_hints_found"
  }

  return "snapshot_ok"
}

function Invoke-BrowserWebSnapshot {
  param(
    [string]$Url,
    [string]$Locale = "en-US"
  )

  $scriptPath = Join-Path $PSScriptRoot "render-web-snapshot.mjs"
  $arguments = @(
    $scriptPath,
    "--url", $Url,
    "--locale", $Locale
  )

  if (![string]::IsNullOrWhiteSpace($ChromePath)) {
    $arguments += @("--chrome-path", $ChromePath)
  }

  $output = & node @arguments 2>&1
  $exitCode = $LASTEXITCODE
  $text = ($output | ForEach-Object { [string]$_ }) -join "`n"

  if ($exitCode -ne 0) {
    return [pscustomobject]@{
      ok = $false
      error = "Browser snapshot failed with exit code $exitCode. $text"
    }
  }

  try {
    return $text | ConvertFrom-Json
  } catch {
    return [pscustomobject]@{
      ok = $false
      error = "Browser snapshot returned invalid JSON. $text"
    }
  }
}

function Should-TryBrowserSnapshot {
  param([string]$Diagnosis, [bool]$AttemptPriceHints)

  if (!$AttemptPriceHints) {
    return $false
  }

  return $Diagnosis -eq "login_required" -or $Diagnosis -eq "no_price_hints"
}

function Invoke-GenericWebSnapshot {
  param(
    [object]$Job,
    [string]$Kind,
    [AllowNull()][string]$Url,
    [bool]$AttemptPriceHints
  )

  if ([string]::IsNullOrWhiteSpace($Url)) {
    throw "Generic web collector job is missing url/base_url."
  }

  $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 45 -Headers @{
    "User-Agent" = "GeoSubResearchBot/2.8 (+https://geosub.org/data-sources; contact: https://geosub.org/zh/contact)"
    "Accept-Language" = "en-US,en;q=0.9,zh-CN;q=0.8"
  }

  $html = [string]$response.Content
  $title = Get-HtmlTitle -Html $html
  $description = Get-MetaDescription -Html $html
  $plainText = Get-PlainTextFromHtml -Html $html
  $priceHints = if ($AttemptPriceHints) { @(Get-PriceHints -Text $plainText) } else { @() }
  $snippetLength = [Math]::Min(360, $plainText.Length)
  $snippet = if ($snippetLength -gt 0) { $plainText.Substring(0, $snippetLength) } else { "" }
  $finalUrl = if ($response.BaseResponse -and $response.BaseResponse.ResponseUri) { [string]$response.BaseResponse.ResponseUri } else { $Url }
  $statusCode = if ($response.StatusCode) { [int]$response.StatusCode } else { $null }
  $diagnosis = Get-WebSnapshotDiagnosis `
    -Title $title `
    -FinalUrl $finalUrl `
    -Text $plainText `
    -PriceHints $priceHints `
    -AttemptPriceHints $AttemptPriceHints
  $browserSnapshot = $null

  if (Should-TryBrowserSnapshot -Diagnosis $diagnosis -AttemptPriceHints $AttemptPriceHints) {
    $browserSnapshot = Invoke-BrowserWebSnapshot -Url $finalUrl
    if ($browserSnapshot -and $browserSnapshot.ok -and $browserSnapshot.diagnosis) {
      $diagnosis = [string]$browserSnapshot.diagnosis
      if ($browserSnapshot.price_hints) {
        $priceHints = @($browserSnapshot.price_hints | ForEach-Object { [string]$_ })
      }
      if ($browserSnapshot.title) {
        $title = [string]$browserSnapshot.title
      }
      if ($browserSnapshot.final_url) {
        $finalUrl = [string]$browserSnapshot.final_url
      }
    }
  }

  $hintText = if ($priceHints.Count -gt 0) { $priceHints -join ", " } else { "none" }
  $output = "Source monitoring completed; no prices collected or published. diagnosis=$diagnosis; title=$title; price_hints=$hintText"

  return [pscustomobject]@{
    Status = "succeeded"
    CollectorKind = $Kind
    Output = $output
    Error = $null
    RawPayload = @{
      collector_kind = $Kind
      product_slug = [string]$Job.product_slug
      source_url = $Url
      final_url = $finalUrl
      http_status = $statusCode
      diagnosis = $diagnosis
      title = $title
      description = $description
      price_hints = @($priceHints)
      text_snippet = $snippet
      text_length = $plainText.Length
      snapshot_only = $true
      collection_outcome = "source_monitoring_only"
      publication_eligible = $false
      observed_count = 0
      price_capability = if ($AttemptPriceHints) { "price_hints_only" } else { "snapshot_only" }
      next_action = "configure_verified_price_adapter"
      browser_snapshot = $browserSnapshot
    }
  }
}

function ConvertTo-KimiReviewResult {
  param([object]$Job, [hashtable]$Payload, [int]$ExitCode, [string[]]$ExpectedCodes, [string]$ScheduledRunId)

  # The collector can propose observations but never certify publication.
  . (Join-Path $PSScriptRoot "app-store-plan-specs.ps1")
  $scope = (Read-AppStorePlanSpecs).kimi.review_storefront
  if (!$scope -or $Job.job_config.app_store_id -ne $scope.app_store_id -or
      $Payload.app_store_id -isnot [string] -or $Payload.app_store_id -ne $scope.app_store_id -or
      $Payload.developer_id -isnot [string] -or $Payload.developer_id -ne $scope.developer_id -or
      $Payload.review_only -isnot [bool] -or
      $Payload.publication_eligible -isnot [bool] -or
      ($Payload.ContainsKey("bundle_id") -and ($Payload.bundle_id -isnot [string] -or $Payload.bundle_id -cne $scope.bundle_id)) -or
      $Payload.ContainsKey("review_outcome") -or $Payload.published_price_count) {
    throw "Collector identity mismatch. Invalid Kimi collection receipt."
  }

  $stores = @($Payload.review_storefronts)
  $matched = @($stores | Where-Object { $_.items.Count -gt 0 })
  $itemCount = [int](($matched | ForEach-Object { $_.items.Count } | Measure-Object -Sum).Sum)
  $transient = @($Payload.transient_country_codes)
  $requested = @($Payload.requested_country_codes)
  $reported = @($stores | ForEach-Object { $_.country_code }) + $transient
  if ($ExpectedCodes.Count -eq 1 -and $ExpectedCodes[0] -in @("DEFAULT", "ALL", "*")) {
    $ExpectedCodes = $scope.country_codes
  }
  if ((($ExpectedCodes | Sort-Object) -join ",") -ne (($requested | Sort-Object) -join ",")) {
    throw "Collector identity mismatch. Kimi storefront scope differs from the dispatched countries."
  }
  if (!$requested.Count -or $requested.Count -ne $reported.Count -or
      @($reported | Select-Object -Unique).Count -ne $requested.Count -or
      @($requested | Where-Object { $_ -notin $scope.country_codes -or $_ -notin $reported }).Count -or
      $Payload.transient_failures -ne $transient.Count -or
      $Payload.matched_storefronts -ne $matched.Count -or $Payload.matched_items -ne $itemCount) {
    throw "Kimi storefront evidence is incomplete or inconsistent."
  }

  $admitted = @{}
  $candidateStores = 0
  foreach ($store in $matched) {
    $accepted = @($store.items | Where-Object { $_.admitted -is [bool] -and $_.admitted })
    if ($accepted.Count -lt $store.items.Count) { $candidateStores++ }
    foreach ($item in $accepted) {
      $rule = $scope.observation_admission.plans | Where-Object { $_.slug -ceq $item.plan_slug }
      if (!$rule -or $admitted.ContainsKey($item.plan_slug) -or $store.country_code -cne "US" -or
          200 -ne $store.http_status -or "available_with_prices" -cne $store.status -or
          $rule.item_name -cne $item.item_name -or $rule.billing_cycle -cne $item.billing_cycle -or
          "USD" -cne $item.currency -or
          ($item.raw_price -isnot [double] -and $item.raw_price -isnot [long] -and $item.raw_price -isnot [int]) -or
          !($item.raw_price -ge $rule.expected_usd_min -and $item.raw_price -le $rule.expected_usd_max)) {
        throw "Collector identity mismatch. Invalid Kimi US admission evidence."
      }
      $admitted[$item.plan_slug] = $true
    }
  }
  # Old review-only receipts predate the split and contain no admission counters.
  if ($admitted.Count -or $Payload.ContainsKey("admitted_items")) {
    foreach ($key in @("admitted_items", "admitted_storefronts", "candidate_items", "candidate_storefronts", "inserted", "skipped")) {
      if ($Payload[$key] -isnot [long] -and $Payload[$key] -isnot [int] -or $Payload[$key] -lt 0) {
        throw "Invalid Kimi admission counter: $key."
      }
    }
    if ($Payload.bundle_id -cne $scope.bundle_id -or $Payload.admitted_items -ne $admitted.Count -or
        $Payload.admitted_storefronts -ne [int]($admitted.Count -gt 0) -or
        $Payload.candidate_items -ne ($itemCount - $admitted.Count) -or
        $Payload.candidate_storefronts -ne $candidateStores -or
        ($Payload.inserted + $Payload.skipped) -ne $admitted.Count) {
      throw "Kimi admission counters and storefront evidence disagree."
    }
  }
  if ($Payload.review_only -ne ($admitted.Count -eq 0) -or $Payload.publication_eligible -ne ($admitted.Count -gt 0) -or
      (!$admitted.Count -and ($Payload.inserted -ne 0 -or $Payload.approval_id -or $Payload.scheduled_run_id)) -or
      ($admitted.Count -and (!$ScheduledRunId -or $ScheduledRunId -cne $Payload.scheduled_run_id -or
        "APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE" -cne $Payload.approval_id -or $transient.Count -or $ExitCode))) {
    throw "Collector identity mismatch. Invalid Kimi scheduled admission."
  }
  $status = "failed"
  if ($transient.Count -gt 0 -and $Payload.collection_outcome -in @("partial_success", "transient_failure")) {
    $reason = "Temporary Kimi storefront failures: $($transient -join ',')."
  } elseif (!$transient.Count -and !$itemCount -and $Payload.collection_outcome -eq "no_matching_prices") {
    $reason = "No matching App Store prices for Kimi."
  } elseif ($ExitCode -eq 0 -and !$transient.Count -and $itemCount -gt 0 -and
      $Payload.review_state -eq "pending_review" -and $Payload.collection_outcome -eq "complete") {
    $Payload.collection_outcome = if ($admitted.Count) { "kimi_us_plus_stability" } else { "kimi_review_only" }
    $status = "succeeded"
    $reason = $null
  } else {
    throw "Kimi review collector did not return a valid result."
  }
  $Payload.inserted_observation_count = $Payload.inserted
  $Payload.skipped_observation_count = [int]$Payload.skipped
  $Payload.published_price_count = 0
  $Payload.collection_evidence = @{
    verified_country_codes = @()
    observed_count = $Payload.inserted
    published_price_count = 0
    pending_stability_count = 0
    storefront_count = $stores.Count
    storefront_evidence = @($stores | ForEach-Object {
      @{ country_code = $_.country_code; status = $_.status; http_status = $_.http_status; checked_at = $_.captured_at }
    })
  }
  return [pscustomobject]@{
    Status = $status
    CollectorKind = "app_store"
    Output = "Kimi matched storefronts: $($matched.Count). Candidate items: $($itemCount - $admitted.Count). Admitted: $($admitted.Count). Inserted: $($Payload.inserted)."
    Error = $reason
    RawPayload = $Payload
  }
}

function Invoke-CollectorScript {
  param([object]$Job, [string]$ScheduledRunId)

  $config = $Job.job_config
  $kind = Get-ConfigValue -Config $config -Name "collector_kind" -Fallback "unknown"
  $productSlug = [string]$Job.product_slug
  $countryCodes = Get-CountryCodes -Config $config

  if ($DryRun) {
    Write-Host "[dry-run] job $($Job.id): kind=$kind product=$productSlug countries=$($countryCodes -join ',')"
    return [pscustomobject]@{
      Status = "skipped"
      CollectorKind = $kind
      Output = "Dry run only."
      Error = $null
      RawPayload = @{ dry_run = $true; collector_kind = $kind }
    }
  }

  $scriptPath = $null
  $scriptParameters = @{}
  $nodeArguments = $null
  $expectedIdentity = $null

  switch ($kind) {
    "app_store" {
      $appId = Get-ConfigValue -Config $config -Name "app_store_id"
      if ([string]::IsNullOrWhiteSpace($appId)) {
        throw "App Store collector job is missing app_store_id."
      }

      $appStoreUrl = Get-ConfigValue -Config $config -Name "url" -Fallback $Job.source_url
      $expectedIdentity = "Using App Store app id $appId for $productSlug."
      $collectorRuntime = Get-ConfigValue -Config $config -Name "collector_runtime"

      if ([string]$Job.product_category -eq "software" -or $collectorRuntime -eq "mjs") {
        $scriptPath = Join-Path $PSScriptRoot "collect-app-store-prices.mjs"
        $nodeArguments = @(
          $scriptPath,
          "--product-slug", $productSlug,
          "--app-id", $appId,
          "--country-codes", ($countryCodes -join ",")
        )
        if ($ScheduledRunId) {
          $nodeArguments += @("--scheduled-run-id", $ScheduledRunId)
        }
        if (![string]::IsNullOrWhiteSpace($appStoreUrl)) {
          $nodeArguments += @("--app-store-url", $appStoreUrl)
        }
        if ($Force) {
          $nodeArguments += "--force"
        }
        if (![string]::IsNullOrWhiteSpace($ChromePath)) {
          $nodeArguments += @("--chrome-path", $ChromePath)
        }
      } else {
        $scriptPath = Join-Path $PSScriptRoot "collect-app-store-prices.ps1"
        $scriptParameters = @{
          ProductSlug = $productSlug
          AppId = $appId
          AppStoreUrl = $appStoreUrl
          CountryCodes = @($countryCodes)
          ContainerName = $ContainerName
          DbName = $DbName
          DbUser = $DbUser
          Force = $Force
        }

        if (![string]::IsNullOrWhiteSpace($ChromePath)) {
          $scriptParameters.ChromePath = $ChromePath
        }
      }
    }
    "google_play" {
      $packageName = Get-ConfigValue -Config $config -Name "google_play_package"
      if ([string]::IsNullOrWhiteSpace($packageName)) {
        throw "Google Play collector job is missing google_play_package."
      }

      $scriptPath = Join-Path $PSScriptRoot "collect-google-play-prices.ps1"
      $scriptParameters = @{
        ProductSlug = $productSlug
        PackageName = $packageName
        CountryCodes = @($countryCodes)
        ContainerName = $ContainerName
        DbName = $DbName
        DbUser = $DbUser
        Force = $true
      }
    }
    "pricing_page" {
      $officialWebSourceKey = Get-ConfigValue -Config $config -Name "official_web_source_key"
      if ($officialWebSourceKey -in @("playstation-store","xbox-store")) {
        $target = Invoke-PsqlJson @"
SELECT row_to_json(t) FROM game_offer_jobs b JOIN game_offer_targets t ON t.id = b.target_id
WHERE b.job_id = $(Quote-SqlString $Job.id)::uuid AND t.product_id = $(Quote-SqlString $Job.product_id)::uuid;
"@
        $expectedPlatform = if ($officialWebSourceKey -eq "playstation-store") { "ps5" } else { "xbox" }
        if (!$target -or $target.platform -ne $expectedPlatform) { throw "Game store target binding mismatch." }
        if ($target.market -notin $countryCodes -and "ALL" -notin $countryCodes -and "DEFAULT" -notin $countryCodes) {
          return [pscustomobject]@{ Status="skipped"; CollectorKind=$kind; Output="Outside selected markets."; Error=$null; RawPayload=@{} }
        }
        $scriptPath = Join-Path $PSScriptRoot "collect-game-offer.mjs"
        $output = ($target | ConvertTo-Json -Compress) | node $scriptPath
        if ($LASTEXITCODE -ne 0) { throw "Game store parser process failed." }
        $offer = ($output -join "") | ConvertFrom-Json
        $status = if ($offer.failure_reason) { "failed" } else { "succeeded" }
        $mode = if ($GamePromoRechecks) { "promo_recheck" } elseif ($Force -or $JobId -or $RunId) { "targeted" } else { "regular_due" }
        return [pscustomobject]@{ Status=$status; CollectorKind=$kind; Error=$offer.failure_reason
          Output="Game store evidence: $($target.platform) $($target.market) $($target.store_product_id)"
          RawPayload=@{ game_offer=$offer; target_id=$target.id; source_key=$officialWebSourceKey; game_run_mode=$mode } }
      }
      if (![string]::IsNullOrWhiteSpace($officialWebSourceKey)) {
        $scriptPath = Join-Path $PSScriptRoot "collect-official-web-prices.mjs"
        $nodeArguments = @(
          $scriptPath,
          "--source-key", $officialWebSourceKey,
          "--product-slug", $productSlug,
          "--country-codes", ($countryCodes -join ",")
        )
        $expectedIdentity = "Using official Web source $officialWebSourceKey for $productSlug."
        $reviewPolicy = Get-ConfigValue -Config $config -Name "official_web_review_policy"
        if (![string]::IsNullOrWhiteSpace($reviewPolicy)) {
          $nodeArguments += @("--review-policy", $reviewPolicy)
        }
        if ($SkipAutoReview) { $nodeArguments += "--skip-auto-review" }

        if (![string]::IsNullOrWhiteSpace($ChromePath)) {
          $nodeArguments += @("--chrome-path", $ChromePath)
        }
        break
      }

      $genericUrl = Get-ConfigValue -Config $config -Name "url" -Fallback $Job.source_url
      return Invoke-GenericWebSnapshot -Job $Job -Kind $kind -Url $genericUrl -AttemptPriceHints $true
    }
    "official_site" {
      $siteUrl = Get-ConfigValue -Config $config -Name "url" -Fallback $Job.source_url
      return Invoke-GenericWebSnapshot -Job $Job -Kind $kind -Url $siteUrl -AttemptPriceHints $false
    }
    default {
      return [pscustomobject]@{
        Status = "skipped"
        CollectorKind = $kind
        Output = "No collector is implemented for collector_kind '$kind'."
        Error = $null
        RawPayload = @{ unsupported = $true; collector_kind = $kind }
      }
    }
  }

  $output = if ($null -ne $nodeArguments) {
    & node @nodeArguments *>&1
  } else {
    & $scriptPath @scriptParameters *>&1
  }
  $exitCode = if ($?) { 0 } else { 1 }
  $text = ($output | ForEach-Object { [string]$_ }) -join "`n"

  $kimiReview = $kind -eq "app_store" -and $productSlug -eq "kimi" -and $null -ne $nodeArguments
  $collectionResult = Get-CollectionResultFromText -Text $text
  if ($exitCode -ne 0 -and !($kimiReview -and $null -ne $collectionResult)) {
    throw "Collector script failed with exit code $exitCode. $text"
  }

  if ($expectedIdentity -and $text -notlike "*$expectedIdentity*") {
    if ($kimiReview) { throw "Collector identity mismatch. Expected '$expectedIdentity'" }
    throw "Collector identity mismatch. Expected '$expectedIdentity' Output: $text"
  }

  $rawPayload = @{
    collector_kind = $kind
    script = [IO.Path]::GetFileName($scriptPath)
  }
  if ($null -ne $collectionResult) {
    foreach ($property in $collectionResult.PSObject.Properties) {
      $rawPayload[$property.Name] = $property.Value
    }
  }
  if ($kimiReview) {
    return ConvertTo-KimiReviewResult -Job $Job -Payload $rawPayload -ExitCode $exitCode -ExpectedCodes @($countryCodes) -ScheduledRunId $ScheduledRunId
  }

  return [pscustomobject]@{
    Status = "succeeded"
    CollectorKind = $kind
    Output = $text
    Error = $null
    RawPayload = $rawPayload
  }
}

function Start-JobRun {
  param(
    [object]$Job,
    [datetime]$StartedAt,
    [AllowNull()][string]$ExistingRunId,
    [bool]$ScheduledSample = $false
  )

  if ($DryRun) {
    return $null
  }

  if (![string]::IsNullOrWhiteSpace($ExistingRunId)) {
    return $ExistingRunId
  }

  try {
    $scheduledMarker = if ($ScheduledSample) { ", 'scheduled_sample', TRUE" } else { "" }
    $run = Invoke-PsqlJson @"
WITH inserted AS (
  INSERT INTO collector_job_runs (
    id,
    job_id,
    product_id,
    source_id,
    status,
    collector_kind,
    started_at,
    raw_payload,
    created_at
  )
  VALUES (
    gen_random_uuid(),
    $(Quote-SqlString $Job.id)::uuid,
    $(Quote-SqlString $Job.product_id)::uuid,
    $(if ($Job.source_id) { "$(Quote-SqlString $Job.source_id)::uuid" } else { "NULL" }),
    'running',
    $(Quote-SqlString (Get-ConfigValue -Config $Job.job_config -Name "collector_kind" -Fallback "unknown")),
    $(Quote-SqlString ($StartedAt.ToUniversalTime().ToString("o")))::timestamptz,
    jsonb_build_object('state', 'started', 'runner_started_at', NOW()$scheduledMarker),
    NOW()
  )
  RETURNING id::text
)
SELECT row_to_json(inserted) FROM inserted;
"@

    return [string]$run.id
  } catch {
    Write-Host "Could not create running collector run row: $($_.Exception.Message)"
    return $null
  }
}

function Set-JobRunAwaitingReview {
  param(
    [AllowNull()][string]$RunId,
    [object]$Result
  )

  if ($DryRun -or [string]::IsNullOrWhiteSpace($RunId)) {
    return
  }

  $output = if ($Result.Output -and $Result.Output.Length -gt 2000) {
    $Result.Output.Substring(0, 2000)
  } else {
    $Result.Output
  }

  Invoke-Psql @"
UPDATE collector_job_runs
SET
  output_excerpt = $(Quote-SqlString $output),
  raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object(
    'state', 'collected_waiting_review',
    'collector_status', $(Quote-SqlString ([string]$Result.Status))
  )
WHERE id = $(Quote-SqlString $RunId)::uuid
  AND status = 'running';
"@
}

function New-AppStoreReviewFailure {
  param([object]$Result, [string]$Reason)
  $failure = [pscustomobject]@{
    Status = "failed"
    CollectorKind = "app_store"
    Output = $Result.Output
    Error = "Automatic review failed after collection: $Reason"
    RawPayload = @{
      collector_status = "succeeded"
      collector_payload = $Result.RawPayload
      auto_review_status = "failed"
      failure_stage = "review"
      failure_phase = "auto_review"
    }
  }
  if ($Result.RawPayload.collection_outcome -eq "kimi_us_plus_stability") {
    $failure.RawPayload["app_store_id"] = $Result.RawPayload.app_store_id
  }
  return $failure
}

function Complete-JobRun {
  param(
    [object]$Job,
    [object]$Result,
    [datetime]$StartedAt,
    [AllowNull()][string]$RunId,
    [int]$ColdStartWaitingGroups = 0
  )

  if ($DryRun) {
    return
  }

  $finishedAt = Get-Date
  $durationMs = [int]([Math]::Max(0, ($finishedAt - $StartedAt).TotalMilliseconds))
  $output = if ($Result.Output -and $Result.Output.Length -gt 2000) { $Result.Output.Substring(0, 2000) } else { $Result.Output }
  $status = [string]$Result.Status
  $errorMessage = if ($Result.Error) { [string]$Result.Error } else { $null }
  $nextRunSql = Get-NextRunSql -Job $Job -Status $status
  if (
    $status -eq "succeeded" -and
    $ColdStartWaitingGroups -gt 0 -and
    ([string]$Job.schedule -in @("daily_light", "daily"))
  ) {
    $nextRunSql = "NOW() + INTERVAL '4 hours'"
    if ($Result.RawPayload -is [hashtable]) {
      $Result.RawPayload["cold_start_accelerated"] = $true
      $Result.RawPayload["cold_start_waiting_groups"] = $ColdStartWaitingGroups
    }
  }
  $jobStatusSql = "'active'"
  $jobConfigSql = "job_config"
  $errorCountSql = "error_count"
  $lastErrorSql = "last_error"
  $failureAttempt = [int]$Job.error_count + 1
  $permanentFailure = Test-PermanentCollectorFailure -Job $Job -Result $Result
  $unsupportedFailure = $status -eq "skipped" -and $permanentFailure
  $failedAttempt = $status -eq "failed" -or $unsupportedFailure
  $reviewFailed = $Result.RawPayload -and $Result.RawPayload.auto_review_status -eq "failed" -and
    $Result.RawPayload.collector_status -eq "succeeded"
  $collectionOutcome = if ($Result.RawPayload) { [string]$Result.RawPayload.collection_outcome } else { "" }
  $kimiAppStore = $Job.product_slug -eq "kimi" -and $Result.CollectorKind -eq "app_store"
  $noMatches = $kimiAppStore -and $status -eq "failed" -and !$permanentFailure -and
    $collectionOutcome -eq "no_matching_prices" -and $Result.RawPayload.transient_failures -eq 0 -and
    $Result.RawPayload.matched_storefronts -eq 0 -and $Result.RawPayload.app_store_id -eq $Job.job_config.app_store_id -and
    $Result.RawPayload.app_store_id -in @("6474233312", "6826112518")
  $retryCountryCodes = if ($Result.RawPayload -and $Result.RawPayload.transient_country_codes) {
    @($Result.RawPayload.transient_country_codes | ForEach-Object { [string]$_ } | Select-Object -Unique)
  } else {
    @()
  }
  $retryableAppStoreFailure = (
    $failedAttempt -and
    !$permanentFailure -and
    [string]$Result.CollectorKind -eq "app_store" -and
    $retryCountryCodes.Count -gt 0 -and
    $collectionOutcome -in @("partial_success", "transient_failure")
  )
  # Maintained official-Web sources quarantine evidence and recover on later
  # scheduled samples. A transient page/layout failure must not create a human
  # restart requirement after the generic three short retries are exhausted.
  $retryableOfficialWebFailure = (
    $failedAttempt -and !$permanentFailure -and
    [string]$Result.CollectorKind -eq "pricing_page" -and
    (Get-ConfigValue -Config $Job.job_config -Name "official_web_source_key") -in @("spotify", "apple-music", "claude-us-pro", "playstation-store", "xbox-store")
  )

  # An unavailable catalog needs no transport retry. After three short
  # retries, restore the full configured scope as well as its interval.
  # Keep the failure streak until a successful check, so a persistent
  # outage cannot start another short retry cycle on every normal run.
  $restoreKimiScope = $kimiAppStore -and $retryableAppStoreFailure -and $failureAttempt -gt 3
  if ($status -eq "succeeded" -or $noMatches -or $restoreKimiScope) {
    $errorCountSql = if ($restoreKimiScope) { "error_count + 1" } else { "0" }
    $lastErrorSql = if ($status -eq "failed") { Quote-SqlString $errorMessage } else { "NULL" }
    if ($status -eq "failed") { $nextRunSql = Get-NextRunSql -Job $Job -Status "succeeded" }
    $jobConfigSql = "COALESCE(job_config, '{}'::jsonb) - 'operational_state' - 'operational_note'" +
      " - 'retry_attempt' - 'retry_country_codes' - 'last_failure_at' - 'last_recovered_at' - 'recovery_failure_count'" +
      " - 'review_retry' - 'review_retry_attempt'"
    if ($restoreKimiScope) {
      $jobConfigSql = "($jobConfigSql) || jsonb_build_object('last_failure_at', NOW())"
    }
  }

  if ($failedAttempt -and !$noMatches -and !$restoreKimiScope) {
    $errorCountSql = "error_count + 1"
    $jobLastError = if ($errorMessage) { $errorMessage } else { [string]$output }
    $lastErrorSql = Quote-SqlString $jobLastError
    $operationalState = if ($permanentFailure) {
      "permanent_failure"
    } elseif ($retryableAppStoreFailure -and $collectionOutcome -eq "partial_success") {
      "app_store_partial_retry"
    } elseif ($retryableAppStoreFailure) {
      "app_store_transient_retry"
    } elseif ($retryableOfficialWebFailure -and $failureAttempt -gt 3) {
      "official_web_isolated_retry"
    } elseif ($failureAttempt -gt 3) {
      "retry_exhausted"
    } else {
      "retry_scheduled"
    }
    $operationalNote = if ($permanentFailure) {
      "Collector configuration is incomplete or unsupported."
    } elseif ($retryableAppStoreFailure -and $collectionOutcome -eq "partial_success") {
      "Some storefronts completed; only transient storefront failures will be retried."
    } elseif ($retryableAppStoreFailure) {
      "All requested storefronts failed transiently and remain scheduled for retry."
    } elseif ($retryableOfficialWebFailure -and $failureAttempt -gt 3) {
      "Official Web evidence remains isolated; ordinary scheduled observations will recover automatically."
    } elseif ($failureAttempt -gt 3) {
      "Automatic retry attempts were exhausted."
    } else {
      "Transient collector failure scheduled for automatic retry."
    }

    if ($permanentFailure -or (!$retryableAppStoreFailure -and !$retryableOfficialWebFailure -and $failureAttempt -gt 3)) {
      $nextRunSql = "NULL"
      $jobStatusSql = "'failed'"
    } elseif (($retryableAppStoreFailure -or $retryableOfficialWebFailure) -and $failureAttempt -gt 3) {
      $nextRunSql = Get-NextRunSql -Job $Job -Status "succeeded"
      $jobStatusSql = "'active'"
    } else {
      $nextRunSql = Get-FailureNextRunSql -Attempt $failureAttempt
      $jobStatusSql = "'active'"
    }

    $retryCountryCodesSql = if ($retryableAppStoreFailure -and $kimiAppStore) {
      # Preserve the array when a single storefront needs another attempt.
      ",`n    'retry_country_codes', $(Quote-SqlString (ConvertTo-Json -InputObject @($retryCountryCodes) -Compress))::jsonb"
    } elseif ($retryableAppStoreFailure) {
      ",`n    'retry_country_codes', $(Quote-SqlJson $retryCountryCodes)"
    } else {
      ""
    }
    $jobConfigSql = @"
COALESCE(job_config, '{}'::jsonb) || jsonb_build_object(
    'operational_state', $(Quote-SqlString $operationalState),
    'operational_note', $(Quote-SqlString $operationalNote),
    'retry_attempt', $failureAttempt,
    'last_failure_at', NOW()$retryCountryCodesSql
  )
"@
  }

  if ($kimiAppStore -and ($noMatches -or $collectionOutcome -eq "kimi_repair_skipped") -and
      $Job.schedule -in @("stale_refresh", "coverage_refresh", "anomaly_watch")) {
    $nextRunSql = "NULL"
    $jobStatusSql = "'paused'"
  }

  if ($Job.schedule -eq "stale_refresh" -and $status -eq "succeeded") {
    $nextRunSql = "NULL"
    $jobStatusSql = "'paused'"
    $jobConfigSql = @"
jsonb_set(
    $jobConfigSql,
    '{stale_success_count}',
    TO_JSONB(COALESCE((job_config ->> 'stale_success_count')::INTEGER, 0) + 1),
    TRUE
  )
"@
  }

  if ($Job.schedule -eq "coverage_refresh" -and $status -eq "succeeded") {
    $nextRunSql = "NULL"
    $jobStatusSql = "'paused'"
    $jobConfigSql = @"
jsonb_set(
    $jobConfigSql,
    '{coverage_success_count}',
    TO_JSONB(COALESCE((job_config ->> 'coverage_success_count')::INTEGER, 0) + 1),
    TRUE
  )
"@
  }

  if ($Job.schedule -eq "anomaly_watch" -and $status -eq "succeeded") {
    $nextRunSql = "NULL"
    $jobStatusSql = "'paused'"
    $jobConfigSql = @"
jsonb_set(
    $jobConfigSql,
    '{anomaly_success_count}',
    TO_JSONB(COALESCE((job_config ->> 'anomaly_success_count')::INTEGER, 0) + 1),
    TRUE
  )
"@
  }

  if ($Result.RawPayload -and $Result.RawPayload.repair_plan) {
    $repairState = if ($Result.RawPayload.repair_resolution) {
      [string]$Result.RawPayload.repair_resolution.state
    } else { "unresolved" }
    $jobConfigSql = @"
($jobConfigSql) || jsonb_build_object(
  'repair_policy', 'app_store_reasoned_repair_v1',
  'repair_state', $(Quote-SqlString $repairState),
  'repair_evaluated_at', NOW()::text
)
"@
    if ($status -eq "skipped" -and !$permanentFailure) {
      $nextRunSql = "NULL"
      $jobStatusSql = "'paused'"
    }
  }

  if ($reviewFailed) {
    $reviewAttempt = 1 + [int](Get-ConfigValue -Config $Job.job_config -Name "review_retry_attempt" -Fallback 0)
    $nextRunSql = Get-FailureNextRunSql -Attempt ([Math]::Min($reviewAttempt, 3))
    $jobStatusSql = "'active'"
    $errorCountSql = "error_count"
    $jobConfigSql = @"
COALESCE(job_config, '{}'::jsonb) || jsonb_build_object(
  'review_retry', TRUE, 'review_retry_attempt', $reviewAttempt,
  'operational_state', 'review_retry_scheduled',
  'operational_note', 'Collection succeeded; retry automatic review without collecting again.'
)
"@
  }

  $runWriteSql = if (![string]::IsNullOrWhiteSpace($RunId)) {
    $runUuid = ([guid]$RunId).ToString()
    $jobUuid = ([guid]$Job.id).ToString()
@"
DO `$finish_run`$ BEGIN
  PERFORM 1 FROM collector_job_runs
    WHERE id='$runUuid'::uuid AND job_id='$jobUuid'::uuid AND status='running' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Collector run is no longer active for this job'; END IF;
END `$finish_run`$;
UPDATE collector_job_runs
SET
  status = $(Quote-SqlString $status),
  finished_at = $(Quote-SqlString ($finishedAt.ToUniversalTime().ToString("o")))::timestamptz,
  duration_ms = $durationMs,
  error_message = $(Quote-SqlString $errorMessage),
  output_excerpt = $(Quote-SqlString $output),
  raw_payload = (raw_payload - 'state') || $(Quote-SqlJson $Result.RawPayload)
WHERE id = '$runUuid'::uuid;
"@
  } else {
@"
INSERT INTO collector_job_runs (
  id,
  job_id,
  product_id,
  source_id,
  status,
  collector_kind,
  started_at,
  finished_at,
  duration_ms,
  error_message,
  output_excerpt,
  raw_payload,
  created_at
)
VALUES (
  gen_random_uuid(),
  $(Quote-SqlString $Job.id)::uuid,
  $(Quote-SqlString $Job.product_id)::uuid,
  $(if ($Job.source_id) { "$(Quote-SqlString $Job.source_id)::uuid" } else { "NULL" }),
  $(Quote-SqlString $status),
  $(Quote-SqlString $Result.CollectorKind),
  $(Quote-SqlString ($StartedAt.ToUniversalTime().ToString("o")))::timestamptz,
  $(Quote-SqlString ($finishedAt.ToUniversalTime().ToString("o")))::timestamptz,
  $durationMs,
  $(Quote-SqlString $errorMessage),
  $(Quote-SqlString $output),
  $(Quote-SqlJson $Result.RawPayload),
  NOW()
);
"@
  }

  if ($Result.RawPayload -and $Result.RawPayload.game_offer) {
    # A rollout hold or operator pause can arrive while the HTTP request is in flight.
    $jobStatusSql = "CASE WHEN status='paused' THEN status ELSE $jobStatusSql END"
  }

$jobWriteSql = @"
UPDATE collector_jobs
SET
  last_run_at = NOW(),
  next_run_at = $nextRunSql,
  success_count = success_count + $(if ($status -eq "succeeded") { 1 } else { 0 }),
  error_count = $errorCountSql,
  last_error = $lastErrorSql,
  status = $jobStatusSql,
  job_config = $jobConfigSql,
  updated_at = NOW()
WHERE id = $(Quote-SqlString $Job.id)::uuid;
"@

  Invoke-Psql ("BEGIN;`n" + $runWriteSql + "`n" + $jobWriteSql + "`nCOMMIT;")

  if (!$SkipAutoReview -and $RunId -and $status -eq "succeeded" -and $Result.RawPayload.game_offer -and
      $Result.RawPayload.game_run_mode -in @("regular_due", "promo_recheck")) {
    # Evidence is durable even if the separate review transaction fails.
    try {
      $reviewSql = Get-Content -LiteralPath (Join-Path $PSScriptRoot "lib/review-game-offer.sql") -Raw -ErrorAction Stop
      $reviewRun = Quote-SqlString $RunId
      Invoke-Psql "BEGIN; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='60s'; SET LOCAL geosub.game_review_run TO $reviewRun; `n$reviewSql`nCOMMIT;"
    } catch {
      Write-Warning "Game offer automatic review failed for run $RunId. Inspect its pending record and audit history. $($_.Exception.Message)"
    }
  }
}

function Get-AppStoreRepairAction {
  param([object]$Issue)

  if ($Issue.resolved -eq $true) { return "resolved" }
  if (![string]::IsNullOrWhiteSpace([string]$Issue.product_slug)) {
    if ($null -eq $script:AppStoreRepairSpecs) {
      . (Join-Path $PSScriptRoot "app-store-plan-specs.ps1")
      $script:AppStoreRepairSpecs = Read-AppStorePlanSpecs
    }
    $productSpec = $script:AppStoreRepairSpecs.([string]$Issue.product_slug)
    $planSpecs = @($productSpec.plans | Where-Object slug -eq ([string]$Issue.plan_slug))
    if ($planSpecs.Count -ne 1) { return "repair_plan_mapping" }
    $planSpec = $planSpecs[0]
    if ($planSpec.review_only -eq $true) { return "verify_plan_eligibility" }
    $cycle = if ($planSpec.PSObject.Properties.Name -contains "billing_cycle") {
      ([string]$planSpec.billing_cycle).Trim().ToLowerInvariant()
    } else { "monthly" }
    if (![string]::IsNullOrWhiteSpace([string]$Issue.billing_cycle) -and
        ([string]$Issue.billing_cycle).Trim().ToLowerInvariant() -ne $cycle) {
      return "repair_plan_mapping"
    }
  }
  if ([string]$Issue.reason_code -eq "app_store_non_monthly_or_region_restricted_item") { return "repair_plan_mapping" }
  if ([string]$Issue.anomaly_reason -eq "This new plan requires manual identity and regional price review before publication.") {
    return "verify_plan_eligibility"
  }
  if ([string]$Issue.reason_code -eq "app_store_plan_order_conflict") { return "repair_plan_mapping" }
  if ([string]$Issue.reason_code -in @(
    "app_store_currency_mismatch", "app_store_local_dollar_parsed_as_usd"
  )) { return "repair_currency_parser" }
  if ([string]$Issue.anomaly_reason -like "*Multiple App Store prices matched this plan*") {
    if ([string]$Issue.price_identity_evidence -eq "app_store_display_name_only") {
      return "verify_sku_entitlements"
    }
    return "repair_plan_mapping"
  }
  if ([string]$Issue.anomaly_reason -match "outside.*range|expected.*range") { return "verify_price_range" }
  if ($Issue.public_plan_not_shown -eq $true) { return "verify_source_visibility" }
  return "collect_independent_evidence"
}

function Get-AppStoreRepairIssues {
  param([object]$Job, [string[]]$CountryCodes)

  $countriesSql = (@($CountryCodes | ForEach-Object { Quote-SqlString $_ })) -join ", "
  if (!$countriesSql) { return @() }
  return @(Invoke-PsqlJson @"
WITH latest AS (
  SELECT DISTINCT ON (observation.plan_id, observation.country_id, observation.price_type)
    observation.*
  FROM price_observations observation
  JOIN countries country ON country.id = observation.country_id
  LEFT JOIN price_sources source ON source.id = observation.source_id
  WHERE observation.product_id = $(Quote-SqlString $Job.product_id)::uuid
    AND observation.billing_platform = 'ios'
    AND country.code IN ($countriesSql)
    AND (observation.source_level = 'A' OR source.type = 'app_store')
  ORDER BY observation.plan_id, observation.country_id, observation.price_type,
    observation.observed_at DESC, observation.created_at DESC, observation.id DESC
)
SELECT COALESCE(json_agg(issue ORDER BY issue.identity_key), '[]'::json)
FROM (
  SELECT
    concat_ws(':', latest.product_id, COALESCE(latest.plan_id::text, 'unknown-plan'),
      latest.country_id, latest.billing_platform, latest.price_type) AS identity_key,
    country.code AS country_code,
    product.slug AS product_slug,
    plan.slug AS plan_slug,
    plan.billing_cycle::text AS billing_cycle,
    CASE WHEN latest.raw_payload ->> 'auto_review_reason_code' = 'automated_anomaly_rechecks_exhausted'
      THEN COALESCE(latest.raw_payload ->> 'previous_auto_review_reason_code', '')
      ELSE COALESCE(latest.raw_payload ->> 'auto_review_reason_code', '')
    END AS reason_code,
    latest.anomaly_reason,
    COALESCE(latest.raw_payload #>> '{raw_snapshot,priceSelection,identityEvidence}', '') AS price_identity_evidence,
    COALESCE(
      plan_availability.status IN ('pending_absence', 'confirmed_absent')
      AND plan_availability.checked_at > latest.observed_at
      AND plan_availability.checked_at <= NOW(),
      FALSE
    ) AS public_plan_not_shown,
    COALESCE(
      NOT latest.anomaly_flag
      AND (latest.status = 'approved' OR (latest.status = 'ignored'
        AND latest.raw_payload ->> 'auto_review_reason_code' = 'superseded_by_published_price'))
      AND price.status = 'published' AND price.data_quality = 'verified'
      AND price.currency = latest.currency AND price.local_price = latest.raw_price
      AND price.last_checked_at >= latest.observed_at
      AND price.last_checked_at >= NOW() - INTERVAL '14 days'
      AND price.last_checked_at <= NOW() AND latest.observed_at <= NOW(),
      FALSE
    ) AS resolved
  FROM latest
  JOIN countries country ON country.id = latest.country_id
  JOIN products product ON product.id = latest.product_id
  LEFT JOIN plans plan ON plan.id = latest.plan_id AND plan.product_id = latest.product_id
  LEFT JOIN app_store_plan_availability_checks plan_availability
    ON plan_availability.plan_id = latest.plan_id
    AND plan_availability.country_id = latest.country_id
    AND plan_availability.billing_platform = latest.billing_platform
  LEFT JOIN region_prices price ON price.product_id = latest.product_id
    AND price.plan_id = latest.plan_id AND price.country_id = latest.country_id
    AND price.billing_platform = latest.billing_platform AND price.price_type = latest.price_type
) issue;
"@)
}

function New-AppStoreRepairPlan {
  param([object[]]$Issues)

  $targets = @($Issues | Where-Object { $_.resolved -ne $true } | ForEach-Object {
    [pscustomobject]@{
      identity_key = $_.identity_key
      country_code = $_.country_code
      action = Get-AppStoreRepairAction -Issue $_
    }
  })
  return @{
    policy = "app_store_reasoned_repair_v1"
    targets = $targets
    country_codes = @($targets | Where-Object action -eq "collect_independent_evidence" |
      ForEach-Object country_code | Sort-Object -Unique)
  }
}

function Measure-AppStoreRepairResolution {
  param([object[]]$Targets, [object[]]$CurrentIssues)

  $current = @{}
  foreach ($issue in $CurrentIssues) { $current[[string]$issue.identity_key] = $issue }
  $unresolved = @($Targets | Where-Object {
    !$current.ContainsKey([string]$_.identity_key) -or
      $current[[string]$_.identity_key].resolved -ne $true
  })
  return @{
    target_count = $Targets.Count
    resolved_count = $Targets.Count - $unresolved.Count
    unresolved_count = $unresolved.Count
    # Missing evidence or an empty plan never proves a repair.
    state = if ($Targets.Count -eq 0) { "no_open_targets" }
      elseif ($unresolved.Count -eq 0) { "resolved" } else { "unresolved" }
  }
}
function Get-AppStoreReviewOutcome {
  param(
    [object]$Job,
    [datetime]$StartedAt,
    [AllowNull()][object]$CollectedAt
  )

  $startedAtSql = Quote-SqlString ($StartedAt.ToUniversalTime().ToString("o"))
  $end = if ($CollectedAt) { [datetime]$CollectedAt } else { [datetime]::UtcNow }
  $collectedAtSql = Quote-SqlString ($end.ToUniversalTime().ToString("o"))
  return Invoke-PsqlJson @"
SELECT row_to_json(outcome)
FROM (
  SELECT
    COUNT(observation.id)::int AS observed_count,
    COUNT(*) FILTER (
      WHERE observation.status = 'approved'::observation_status
    )::int AS approved_count,
    COUNT(*) FILTER (
      WHERE observation.status = 'pending'::observation_status
        AND NOT COALESCE(observation.anomaly_flag, FALSE)
    )::int AS pending_stability_count,
    COUNT(*) FILTER (
      WHERE COALESCE(observation.anomaly_flag, FALSE)
        OR observation.status IN (
          'rejected'::observation_status,
          'ignored'::observation_status
        )
    )::int AS isolated_count,
    COUNT(*) FILTER (
      WHERE observation.status = 'rejected'::observation_status
    )::int AS rejected_count,
    COUNT(*) FILTER (
      WHERE observation.status = 'ignored'::observation_status
    )::int AS ignored_count,
    COUNT(*) FILTER (
      WHERE COALESCE(observation.anomaly_flag, FALSE)
    )::int AS anomaly_count,
    (
      SELECT COUNT(price.id)::int
      FROM region_prices price
      WHERE price.product_id = $(Quote-SqlString $Job.product_id)::uuid
        AND price.status = 'published'::publish_status
        AND price.billing_platform = 'ios'::billing_platform
        AND price.data_quality = 'verified'::data_quality
        AND price.updated_at >= $startedAtSql::timestamptz
        AND price.updated_at <= NOW() + INTERVAL '1 minute'
    ) AS published_price_count,
    -- Updated-at alone also changes on derived US benchmarks and tax refresh.
    -- Count a storefront only if a price and a clean capture from this request
    -- match on product, country, plan, source, platform, type, time and amount.
    (
      SELECT COALESCE(json_agg(DISTINCT c.code ORDER BY c.code), '[]'::json)
      FROM region_prices rp
      JOIN countries c ON c.id=rp.country_id
      JOIN price_observations o ON o.product_id=rp.product_id
        AND o.plan_id=rp.plan_id AND o.country_id=rp.country_id
        AND o.source_id=rp.primary_source_id AND o.billing_platform=rp.billing_platform
        AND o.price_type=rp.price_type AND o.observed_at=rp.last_checked_at
        AND o.currency=rp.currency AND o.raw_price=rp.local_price
      WHERE rp.product_id=$(Quote-SqlString $Job.product_id)::uuid
        AND rp.billing_platform='ios' AND rp.price_type='list_price'
        AND rp.status='published' AND rp.data_quality='verified'
        AND o.observed_at BETWEEN $startedAtSql::timestamptz AND LEAST($collectedAtSql::timestamptz,NOW())
        AND NOT COALESCE(o.anomaly_flag,FALSE)
        AND (o.status IN ('approved','pending') OR
          (o.status='ignored' AND o.raw_payload->>'auto_review_reason_code'='superseded_by_published_price'))
    ) AS verified_country_codes,
    (
      SELECT COUNT(DISTINCT availability.country_id)::int
      FROM app_store_availability_checks availability
      WHERE availability.product_id = $(Quote-SqlString $Job.product_id)::uuid
        AND availability.checked_at >= $startedAtSql::timestamptz
        AND availability.checked_at <= NOW() + INTERVAL '1 minute'
    ) AS storefront_count,
    (
      SELECT COALESCE(
        json_agg(
          json_build_object(
            'country_code', country.code,
            'status', availability.status,
            'http_status', availability.http_status,
            'final_url', availability.final_url,
            'reason', availability.reason,
            'checked_at', availability.checked_at
          )
          ORDER BY country.code
        ),
        '[]'::json
      )
      FROM app_store_availability_checks availability
      JOIN countries country ON country.id = availability.country_id
      WHERE availability.product_id = $(Quote-SqlString $Job.product_id)::uuid
        AND availability.checked_at >= $startedAtSql::timestamptz
        AND availability.checked_at <= NOW() + INTERVAL '1 minute'
    ) AS storefront_evidence,
    NOW() AS captured_at
  FROM price_observations observation
  WHERE observation.product_id = $(Quote-SqlString $Job.product_id)::uuid
    AND observation.billing_platform = 'ios'::billing_platform
    AND observation.created_at >= $startedAtSql::timestamptz
    AND observation.created_at <= NOW() + INTERVAL '1 minute'
) outcome;
"@
}

function Get-KimiReviewOutcome {
  param([object]$Job, [object]$Payload)

  # A concurrent refresh, legacy record or earlier approved price cannot
  # certify this capture. A sampling-cooldown skip has no row of its own.
  $outcome = Invoke-PsqlJson @"
WITH samples AS (
  SELECT o.status, o.anomaly_flag, EXISTS (
    SELECT 1 FROM region_prices rp
    WHERE rp.product_id=o.product_id AND rp.country_id=o.country_id AND rp.plan_id=o.plan_id
      AND rp.primary_source_id=o.source_id AND rp.billing_platform=o.billing_platform
      AND rp.price_type=o.price_type AND rp.currency=o.currency AND rp.local_price=o.raw_price
      AND rp.status='published' AND rp.data_quality='verified' AND rp.last_checked_at=o.observed_at
      AND NOT COALESCE(o.anomaly_flag,FALSE)
      AND (o.status IN ('approved','pending') OR
        (o.status='ignored' AND o.raw_payload->>'auto_review_reason_code'='superseded_by_published_price'))
  ) AS verified
  FROM price_observations o
  JOIN countries c ON c.id=o.country_id AND c.code='US'
  JOIN plans p ON p.id=o.plan_id AND p.product_id=o.product_id AND p.slug IN ('ios-plus','ios-plus-yearly')
  WHERE o.product_id=$(Quote-SqlString $Job.product_id)::uuid
    AND o.source_id=$(Quote-SqlString $Job.source_id)::uuid
    AND o.billing_platform='ios' AND o.price_type='list_price' AND o.currency='USD'
    AND o.raw_payload->>'scheduled_run_id'=$(Quote-SqlString $Payload.scheduled_run_id)
    AND o.raw_payload @> '{"app_store_id":"6826112518","developer_id":"6825736926",
      "bundle_id":"com.moonshot.kimichat-oversea","publication_eligible":true,
      "approval_id":"APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE"}'::jsonb
)
SELECT row_to_json(outcome) FROM (
  SELECT COUNT(*)::int AS observed_count,
    COUNT(*) FILTER (WHERE status='approved')::int AS approved_count,
    COUNT(*) FILTER (WHERE status='pending' AND NOT COALESCE(anomaly_flag,FALSE))::int AS pending_stability_count,
    COUNT(*) FILTER (WHERE anomaly_flag OR status IN ('rejected','ignored'))::int AS isolated_count,
    COUNT(*) FILTER (WHERE status='rejected')::int AS rejected_count,
    COUNT(*) FILTER (WHERE status='ignored')::int AS ignored_count,
    COUNT(*) FILTER (WHERE anomaly_flag)::int AS anomaly_count,
    COUNT(*) FILTER (WHERE verified)::int AS published_price_count,
    CASE WHEN bool_or(verified) THEN '["US"]'::json ELSE '[]'::json END AS verified_country_codes,
    NOW() AS captured_at
  FROM samples
) outcome;
"@
  if ($null -eq $outcome -or $outcome.observed_count -ne $Payload.inserted) {
    throw "Kimi scheduled sample count differs from the collection receipt."
  }
  # The replacement listing does not own the legacy availability tables.
  $outcome | Add-Member -NotePropertyName storefront_count -NotePropertyValue $Payload.collection_evidence.storefront_count
  $outcome | Add-Member -NotePropertyName storefront_evidence -NotePropertyValue $Payload.collection_evidence.storefront_evidence
  return $outcome
}

function Add-AppStoreRunEvidence {
  param(
    [object]$Job,
    [object]$Result,
    [datetime]$StartedAt
  )

  if ($Job.product_slug -eq "kimi" -and $Result.RawPayload.collection_outcome -eq "kimi_us_plus_stability") {
    $outcome = Get-KimiReviewOutcome -Job $Job -Payload $Result.RawPayload
    $Result.RawPayload["published_price_count"] = $outcome.published_price_count
    $Result.Output += " Verified prices: $($outcome.published_price_count)."
  } else {
    $outcome = Get-AppStoreReviewOutcome -Job $Job -StartedAt $StartedAt -CollectedAt $Result.RawPayload.collection_finished_at
  }
  $payload = @{}

  if ($Result.RawPayload -is [System.Collections.IDictionary]) {
    foreach ($key in $Result.RawPayload.Keys) {
      $payload[[string]$key] = $Result.RawPayload[$key]
    }
  } elseif ($Result.RawPayload) {
    foreach ($property in $Result.RawPayload.PSObject.Properties) {
      $payload[$property.Name] = $property.Value
    }
  }

  $payload["collection_evidence"] = $outcome
  $payload["country_codes"] = @(Get-CountryCodes -Config $Job.job_config)
  $payload["schedule"] = [string]$Job.schedule
  $Result.RawPayload = $payload
  return $Result
}

function Add-AppStoreReviewOutcome {
  param(
    [object]$Job,
    [object]$Result,
    [datetime]$StartedAt
  )

  $evidenceStartedAt = $StartedAt
  if ($Result.RawPayload["collection_started_at"]) {
    $evidenceStartedAt = [datetime]$Result.RawPayload["collection_started_at"]
  }
  $Result = Add-AppStoreRunEvidence -Job $Job -Result $Result -StartedAt $evidenceStartedAt
  $Result.RawPayload["auto_review_status"] = "succeeded"
  $Result.RawPayload["review_outcome"] = $Result.RawPayload["collection_evidence"]
  if ($Result.RawPayload["repair_plan"]) {
    $plan = $Result.RawPayload["repair_plan"]
    $countries = @($plan.targets | ForEach-Object country_code | Sort-Object -Unique)
    $current = @(Get-AppStoreRepairIssues -Job $Job -CountryCodes $countries)
    $Result.RawPayload["repair_resolution"] = Measure-AppStoreRepairResolution `
      -Targets $plan.targets -CurrentIssues $current
  }
  # Execution success alone is not proof that every original issue was resolved.
  $evidence = $Result.RawPayload["collection_evidence"]
  $Result.RawPayload["repair_outcome"] = if ([int]$evidence.anomaly_count -gt 0) {
    "isolated_unresolved"
  } elseif ([int]$evidence.pending_stability_count -gt 0) {
    "waiting_for_evidence"
  } elseif ([int]$evidence.published_price_count -gt 0) {
    "published_evidence_updated"
  } else {
    "no_verified_replacement"
  }
  if ($Result.RawPayload["repair_resolution"]) {
    $Result.RawPayload["repair_outcome"] = $Result.RawPayload["repair_resolution"].state
  }
  return $Result
}

$promoClaim = $null
if ($GamePromoRechecks) {
  if ($DryRun -or $JobId -or $RunId -or $CountryCodes -or $ProductSlug -or $CollectorKind) {
    throw "The game promotion tick accepts no job or market filters."
  }
  $promoClaim = Invoke-PsqlJson "SELECT row_to_json(c) FROM claim_game_promo_recheck() c;"
  if (!$promoClaim) { return }
  $JobId = $promoClaim.job_id
  $Force = $true
  $Limit = 1
}

# The Linux wrapper has admitted this process under flock. Start its execution
# clock before recovery/housekeeping can reconcile its pre-existing admin row.
if (!$DryRun -and $RunId) {
  $jobMatch = if ($JobId) { "AND job_id = $(Quote-SqlString $JobId)::uuid" } else { "" }
  $admitted = Invoke-PsqlJson @"
WITH admitted AS (
  UPDATE collector_job_runs
  SET raw_payload = raw_payload || jsonb_build_object('state', 'started', 'runner_started_at', NOW())
  WHERE id = $(Quote-SqlString $RunId)::uuid AND status = 'running' $jobMatch
    AND raw_payload ->> 'state' IN ('queued_from_admin','worker_claimed','spawned')
  RETURNING job_id::text
)
SELECT row_to_json(admitted) FROM admitted;
"@
  if (!$admitted) { throw "Collector run is no longer awaiting startup for this job." }
  $JobId = [string]$admitted.job_id
}

if (!$GamePromoRechecks) {
  if (!$DryRun) {
    Invoke-Psql @"
SELECT *
FROM reconcile_stale_collector_runs(3, 20, 3);
"@
  }
  Repair-ResolvedSharedSpecFailures
  Repair-RetryExhaustedAppStoreTransientFailures
  Invoke-OperationalRecovery
  Queue-AppStoreRechecks
}

$jobs = @(Get-DueJobs)
$requestedRunId = $RunId

if ($jobs.Count -eq 0) {
  if ($promoClaim) {
    Invoke-Psql "SELECT finish_game_promo_recheck($(Quote-SqlString $promoClaim.token)::uuid, FALSE);"
  }
  if (!$DryRun -and $requestedRunId) { throw "Requested collector job is not eligible to run." }
  Write-Host "No collector jobs are due."
  return
}

$summary = @{
  checked = 0
  succeeded = 0
  skipped = 0
  failed = 0
  appStoreSucceeded = 0
}
$pendingAppStoreCompletions = @()
$completedWebPublications = @()
$completedWebJobs = @()

foreach ($job in $jobs) {
  $summary.checked += 1
  $startedAt = Get-Date
  $existingRunId = if ($summary.checked -eq 1) { $requestedRunId } else { $null }
  $kimiReplacementJob = $job.product_slug -eq "kimi" -and $job.job_config.collector_kind -eq "app_store" -and
    $job.job_config.app_store_id -eq "6826112518"
  # The normal queue passes only the DB connection and batch limit. Ad-hoc
  # filters, manual queue rows and repair/forced runs may inspect candidates only.
  $scheduledKimi = $kimiReplacementJob -and $job.schedule -in @("daily_light", "daily", "weekly_full") -and
    !$DryRun -and !$Force -and !$SkipAutoReview -and !$JobId -and !$RunId -and !$existingRunId -and
    !$CollectorKind -and !$ProductSlug -and !$PrimarySourceOnly -and !$CountryCodes -and
    !$PSBoundParameters.ContainsKey("DefaultCountryCodes") -and !$PSBoundParameters.ContainsKey("ChromePath")
  $scheduledSample = $scheduledKimi -and (Get-ConfigValue -Config $job.job_config -Name "review_retry") -ne "true"
  try {
    $jobRunId = Start-JobRun -Job $job -StartedAt $startedAt -ExistingRunId $existingRunId -ScheduledSample $scheduledSample
    if (!$DryRun -and !$jobRunId) {
      throw "Collector job could not create a running record."
    }
  } catch {
    $summary.failed += 1
    Write-Warning "Collector job $($job.id) could not start: $($_.Exception.Message)"
    continue
  }
  Write-Host "Running collector job: $($job.id) product=$($job.product_slug)"

  try {
    $repairPlan = $null
    # The replacement's proposals cannot repair or revalidate the legacy
    # catalog. Do not run its repair policy, consume attempts or replay review.
    if (!$DryRun -and $kimiReplacementJob -and $job.schedule -in @("stale_refresh", "coverage_refresh", "anomaly_watch")) {
      $result = [pscustomobject]@{
        Status = "skipped"; CollectorKind = "app_store"; Error = $null
        Output = "Kimi review only. Skipped legacy catalog repair."
        RawPayload = @{
          collector_kind = "app_store"; collection_outcome = "kimi_repair_skipped"
          app_store_id = [string]$job.job_config.app_store_id; review_only = $true; publication_eligible = $false
        }
      }
      Complete-JobRun -Job $job -Result $result -StartedAt $startedAt -RunId $jobRunId
      $summary.skipped += 1
      continue
    }
    if (!$DryRun -and !$SkipAutoReview -and (!$kimiReplacementJob -or $scheduledKimi) -and
        (Get-ConfigValue -Config $job.job_config -Name "review_retry") -eq "true") {
      $previous = Invoke-PsqlJson @"
SELECT (raw_payload -> 'collector_payload') || jsonb_build_object(
  'collection_started_at', COALESCE(
    raw_payload -> 'collector_payload' ->> 'collection_started_at', started_at::text
  )
)
FROM collector_job_runs
WHERE job_id = $(Quote-SqlString $job.id)::uuid
  AND raw_payload ->> 'collector_status' = 'succeeded'
  AND raw_payload ->> 'auto_review_status' = 'failed'
ORDER BY started_at DESC LIMIT 1;
"@
      if ($null -eq $previous) { throw "Review retry has no successful collection evidence." }
      if ($kimiReplacementJob -and ("kimi_us_plus_stability" -cne $previous.collection_outcome -or
          "6826112518" -cne $previous.app_store_id -or $previous.publication_eligible -isnot [bool] -or
          !$previous.publication_eligible -or !$previous.scheduled_run_id -or
          "APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE" -cne $previous.approval_id)) {
        throw "Kimi review retry requires an approved scheduled sample."
      }
      $result = [pscustomobject]@{
        Status = "succeeded"; CollectorKind = "app_store"
        Output = "Retrying automatic review using previously collected evidence."
        Error = $null; RawPayload = @{}
      }
      foreach ($property in $previous.PSObject.Properties) { $result.RawPayload[$property.Name] = $property.Value }
      $result.RawPayload["review_only_retry"] = $true
      $pendingAppStoreCompletions += [pscustomobject]@{
        Job = $job; Result = $result; StartedAt = $startedAt; RunId = $jobRunId
      }
      $summary.succeeded += 1
      continue
    }
    if (!$DryRun -and $job.schedule -eq "anomaly_watch" -and
        (Get-ConfigValue -Config $job.job_config -Name "collector_kind") -eq "app_store") {
      $issues = @(Get-AppStoreRepairIssues -Job $job -CountryCodes (Get-CountryCodes -Config $job.job_config))
      $repairPlan = New-AppStoreRepairPlan -Issues $issues
    }
    if ($null -ne $repairPlan -and $repairPlan.country_codes.Count -eq 0) {
      $result = [pscustomobject]@{
        Status = "skipped"
        CollectorKind = "app_store"
        Output = "No evidence-only repair is applicable. See repair_plan for the next action."
        Error = $null
        RawPayload = @{ repair_plan = $repairPlan }
      }
      $result.RawPayload["repair_resolution"] = Measure-AppStoreRepairResolution `
        -Targets $repairPlan.targets -CurrentIssues $issues
    } else {
      if ($null -ne $repairPlan) {
        # Narrow this one execution; the persisted configured country scope is retained.
        $job.job_config.country_codes = @($repairPlan.country_codes)
      }
      $scheduledRunId = if ($scheduledSample) { $jobRunId } else { $null }
      $result = Invoke-CollectorScript -Job $job -ScheduledRunId $scheduledRunId
      if ($null -ne $repairPlan) { $result.RawPayload["repair_plan"] = $repairPlan }
    }
    if (!$SkipAutoReview -and $result.CollectorKind -eq "pricing_page" -and $result.RawPayload -and
        ($result.Status -eq "succeeded" -or [int]$result.RawPayload.published_price_count -gt 0) -and
        [string]$result.RawPayload.source_key -in @("spotify", "apple-music")) {
      $completedWebPublications += [string]$job.product_slug
      $completedWebJobs += [string]$job.id
    }
    if ($result.Status -eq "succeeded") { $summary.succeeded += 1 }
    elseif ($result.Status -eq "skipped") { $summary.skipped += 1 }
    else { $summary.failed += 1 }
    $reviewable = !$kimiReplacementJob -or ($scheduledSample -and $result.RawPayload.collection_outcome -eq "kimi_us_plus_stability")
    if ($result.Status -eq "succeeded" -and $result.CollectorKind -eq "app_store" -and $reviewable) {
      $summary.appStoreSucceeded += 1
    }
    if (
      !$SkipAutoReview -and
      $reviewable -and
      $result.Status -eq "succeeded" -and
      $result.CollectorKind -eq "app_store"
    ) {
      $result.RawPayload["collection_started_at"] = $startedAt.ToUniversalTime().ToString("o")
      $result.RawPayload["collection_finished_at"] = [datetime]::UtcNow.ToString("o")
      Set-JobRunAwaitingReview -RunId $jobRunId -Result $result
      $pendingAppStoreCompletions += [pscustomobject]@{
        Job = $job
        Result = $result
        StartedAt = $startedAt
        RunId = $jobRunId
      }
    } else {
      Complete-JobRun -Job $job -Result $result -StartedAt $startedAt -RunId $jobRunId
    }
  } catch {
    $summary.failed += 1
    $failureText = $_.Exception.Message
    $collectionResult = Get-CollectionResultFromText -Text $failureText
    $kimiNoMatches = $job.product_slug -eq "kimi" -and $job.job_config.collector_kind -eq "app_store" -and
      $collectionResult.collection_outcome -eq "no_matching_prices"
    if ($kimiNoMatches) { $failureText = "No matching App Store prices for Kimi." }
    $failurePayload = @{
      error = $failureText
      collector_kind = Get-ConfigValue -Config $job.job_config -Name "collector_kind" -Fallback "unknown"
      requested_country_codes = @(Get-CountryCodes -Config $job.job_config)
    }
    if ($job.job_config.official_web_source_key -in @("playstation-store","xbox-store")) {
      $failurePayload.game_offer = @{ failure_reason="fetch_error"; observed_at=$startedAt.ToUniversalTime().ToString("o") }
    }
    if ($null -ne $repairPlan) {
      $failurePayload["repair_plan"] = $repairPlan
    }
    if ($null -ne $collectionResult) {
      foreach ($property in $collectionResult.PSObject.Properties) {
        $failurePayload[$property.Name] = $property.Value
      }
    }
    if ($kimiReplacementJob) {
      $failurePayload.app_store_id = [string]$job.job_config.app_store_id
      $failurePayload.inserted_observation_count = 0
      $failurePayload.published_price_count = 0
    }
    $failedResult = [pscustomobject]@{
      Status = "failed"
      CollectorKind = Get-ConfigValue -Config $job.job_config -Name "collector_kind" -Fallback "unknown"
      Output = $failureText
      Error = $failureText
      RawPayload = $failurePayload
    }
    if ($failedResult.CollectorKind -eq "app_store" -and !$kimiReplacementJob) {
      $failedResult = Add-AppStoreRunEvidence -Job $job -Result $failedResult -StartedAt $startedAt
      if ($kimiNoMatches) {
        $failedResult.RawPayload.inserted_observation_count = 0
        $failedResult.RawPayload.published_price_count = 0
        $failedResult.RawPayload.collection_evidence.verified_country_codes = @()
        $failedResult.RawPayload.collection_evidence.published_price_count = 0
        $failedResult.RawPayload.collection_evidence.observed_count = 0
      }
    }
    Complete-JobRun -Job $job -Result $failedResult -StartedAt $startedAt -RunId $jobRunId
    Write-Host "Failed: $failureText"
  }
}

if ($promoClaim) {
  $ok = if ($summary.succeeded -eq 1 -and $summary.failed -eq 0) { "TRUE" } else { "FALSE" }
  Invoke-Psql "SELECT finish_game_promo_recheck($(Quote-SqlString $promoClaim.token)::uuid, $ok);"
}
$reportRefreshProducts = @($completedWebPublications | Select-Object -Unique)
if (!$SkipAutoReview -and $pendingAppStoreCompletions.Count -gt 0) {
  Write-Host "Running App Store stability auto-review after collection."
  # Restrict lifecycle changes to products completed by this batch so the
  # Existing manual completion revalidation and the report refresh below
  # operate on the completed product scope.
  $completedIdentityProductsSql = (@($pendingAppStoreCompletions | ForEach-Object {
    Quote-SqlString ([string]$_.Job.product_slug)
  } | Select-Object -Unique)) -join ", "
  $reviewBatchError = $null
  try {
    Invoke-Psql "SELECT refresh_matching_app_store_prices() AS revalidated_prices;"
    $reviewResults = @(Invoke-PsqlJson @"
SELECT COALESCE(json_agg(review), '[]'::json)
FROM run_app_store_stability_auto_review(FALSE, 3, 80, 14) review;
"@)
    Invoke-Psql @"
SELECT reconcile_app_store_identity_ambiguities(completed.product_slug) AS identity_quarantined
FROM unnest(ARRAY[$completedIdentityProductsSql]::TEXT[]) AS completed(product_slug);

SELECT quarantine_published_app_store_price_outliers() AS quarantined_published_outliers;

SELECT quarantine_unconfirmed_stale_app_store_prices(14, 3) AS quarantined_unconfirmed_stale_prices;

SELECT *
FROM close_exhausted_app_store_anomalies(3);

SELECT refresh_plan_affordability_metrics() AS refreshed_rows;

SELECT refresh_inferred_app_store_tax_profiles() AS inserted_tax_profiles;
"@
  } catch {
    $reviewBatchError = $_.Exception.Message
  }

  foreach ($completion in $pendingAppStoreCompletions) {
    try {
      $jobReviews = @($reviewResults | Where-Object {
        $_.product_slug -eq $completion.Job.product_slug -and
        ($completion.Result.RawPayload.collection_outcome -ne "kimi_us_plus_stability" -or
          ($_.country_code -eq "US" -and $_.plan_slug -in @("ios-plus", "ios-plus-yearly")))
      })
      $reviewErrors = @($jobReviews | Where-Object { $_.reason_code -eq "app_store_review_failed" })
      if ($reviewBatchError -or $reviewErrors.Count -gt 0) {
        $reason = if ($reviewBatchError) { $reviewBatchError } else { "A price group needs review retry." }
        throw $reason
      }
      $completedResult = Add-AppStoreReviewOutcome `
        -Job $completion.Job `
        -Result $completion.Result `
        -StartedAt $completion.StartedAt
      $waitingGroups = @($jobReviews | Where-Object { $_.reason_code -eq "waiting_for_more_app_store_samples" }).Count
      Complete-JobRun `
        -Job $completion.Job `
        -Result $completedResult `
        -StartedAt $completion.StartedAt `
        -RunId $completion.RunId `
        -ColdStartWaitingGroups $waitingGroups
    } catch {
      $reviewError = $_.Exception.Message
      $summary.succeeded -= 1
      $summary.failed += 1
      $failedResult = New-AppStoreReviewFailure -Result $completion.Result -Reason $reviewError
      if ($completion.Result.RawPayload.repair_plan) {
        $failedResult.RawPayload["repair_plan"] = $completion.Result.RawPayload.repair_plan
      }
      Complete-JobRun `
        -Job $completion.Job `
        -Result $failedResult `
        -StartedAt $completion.StartedAt `
        -RunId $completion.RunId
      Write-Host "App Store review failed for $($completion.Job.product_slug); scheduled review-only retry."
    }
  }
  $reportRefreshProducts = @(@($reportRefreshProducts) + @($pendingAppStoreCompletions | ForEach-Object { [string]$_.Job.product_slug }) | Select-Object -Unique)
}

# Scheduled runs also refresh report origin/edge caches, with no human queue.
# A cache failure is a system-task failure; successful collection rows stay true.
if ($completedWebJobs.Count -gt 0) {
  & node (Join-Path $PSScriptRoot "refresh-official-web-publication.mjs") --job-ids-json (ConvertTo-Json -InputObject @($completedWebJobs) -Compress)
  if ($LASTEXITCODE -ne 0) { throw "Official Web publication cache refresh failed after successful collection." }
}
if ($reportRefreshProducts.Count -gt 0 -and $env:GEOSUB_CONTENT_DISTRIBUTION -eq "cloudflare") {
  & node (Join-Path $PSScriptRoot "refresh-collected-reports.mjs") --products-json (ConvertTo-Json -InputObject @($reportRefreshProducts) -Compress)
  if ($LASTEXITCODE -ne 0) { throw "Automatic report cache refresh failed after successful collection." }
}

Write-Host "Collector jobs complete. Checked: $($summary.checked). Succeeded: $($summary.succeeded). Skipped: $($summary.skipped). Failed: $($summary.failed)."

# A successful scheduler process must not hide failed child collections.
if ($summary.failed -gt 0) {
  throw "Collector batch completed with $($summary.failed) failed job(s). See collector_job_runs for per-job results."
}
