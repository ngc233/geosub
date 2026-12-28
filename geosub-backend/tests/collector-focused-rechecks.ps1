# Exercise the real collector dispatch, sample writes and completion journal.
# Both HTTP clients are isolated fixtures. Review policy is tested separately.
$ErrorActionPreference = 'Stop'
$uri = [uri]$env:DATABASE_URL
if ($uri.Scheme -notin @('postgres','postgresql') -or $uri.Host -notin @('localhost','127.0.0.1','[::1]') -or
    $uri.AbsolutePath -notmatch '^/geosub_identity_test(?:_\w+)?$' -or
    [uri]::UnescapeDataString($uri.Query.Replace('+',' ')) -notmatch '^\?options=-c search_path=focused_\d+,public$') {
  throw 'An isolated local focused schema is required'
}

$scripts = (Resolve-Path "$PSScriptRoot/../scripts").Path
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile("$scripts/run-collector-jobs.ps1",[ref]$null,[ref]$errors)
if ($errors.Count) { throw 'Invalid runner script' }
foreach ($f in $ast.FindAll({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst]},$false)) {
  . ([scriptblock]::Create($f.Extent.Text.Replace('$PSScriptRoot', "'" + $scripts.Replace("'","''") + "'")))
}
function docker { throw 'No container access in this fixture' }
function Invoke-RestMethod { throw 'No live FX requests in this fixture' }
function Invoke-WebRequest {
  param($Uri)
  if ($Uri -notmatch '^https://apps\.apple\.com/us/.*id6448311069') { throw 'Unexpected fixture URL' }
  return @{
    StatusCode=200; FinalUrl=$Uri
    Content='<div class="text-pair"><span>ChatGPT Plus</span><span>$20.00</span></div>'
  }
}
if (!$env:NODE_OPTIONS -or !$env:GEOSUB_APP_STORE_CACHE_DIR) { throw 'Missing offline fixtures' }
$database = Invoke-PsqlJson "SELECT json_build_object('name',current_database(),'schema',current_schema())"
if ('/' + $database.name -ne $uri.AbsolutePath -or $database.schema -notmatch '^focused_\d+$') {
  throw 'Unexpected database or schema'
}

foreach ($slug in @('chatgpt','dropbox')) {
  $job = Invoke-PsqlJson @"
SELECT row_to_json(t) FROM (
  SELECT j.*,p.slug AS product_slug,p.category::text AS product_category
  FROM collector_jobs j JOIN products p ON p.id=j.product_id
  WHERE p.slug='$slug' AND j.schedule='stale_refresh'
) t
"@
  $started = Get-Date
  $run = Start-JobRun -Job $job -StartedAt $started
  if (!$run) { throw 'Could not start focused collection' }
  $result = Invoke-ScopedCollectorScript -Job $job -RunId $run
  if ($result.Status -ne 'succeeded' -or $result.RawPayload.inserted -ne 1) { throw $result.Output }
  $result.RawPayload['collection_started_at'] = $started.ToUniversalTime().ToString('o')
  $result.RawPayload['collection_finished_at'] = [datetime]::UtcNow.ToString('o')
  Set-JobRunAwaitingReview -RunId $run -Result $result
  $completed = Add-AppStoreReviewOutcome -Job $job -Result $result -StartedAt $started
  Complete-JobRun -Job $job -Result $completed -StartedAt $started -RunId $run
}

# Three short retries stay enabled. Only an exhausted focused job yields its slot.
foreach ($case in @(
    @{schedule='stale_refresh';errors=2;expected='active'},
    @{schedule='stale_refresh';errors=3;expected='paused'},
    @{schedule='daily';errors=3;expected='active'}
)) {
  $job.schedule = $case.schedule
  $job.error_count = $case.errors
  $started = Get-Date
  $run = Start-JobRun -Job $job -StartedAt $started
  if (!$run) { throw 'Could not start retry fixture' }
  $failure = @{Status='failed';CollectorKind='app_store';Error='transient';RawPayload=@{
    transient_country_codes=@('US');collection_outcome='transient_failure'
  }}
  Complete-JobRun -Job $job -Result $failure -StartedAt $started -RunId $run
  $row = Invoke-PsqlJson "SELECT row_to_json(j) FROM collector_jobs j WHERE id='$($job.id)'"
  if ($row.status -ne $case.expected -or ($null -eq $row.next_run_at) -ne ($row.status -eq 'paused')) {
    throw 'Unexpected retry schedule'
  }
}
