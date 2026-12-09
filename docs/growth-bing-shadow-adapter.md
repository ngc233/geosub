# Bing growth shadow adapter

`geosub-backend/scripts/growth-bing-shadow.mjs` is a read-only adapter for the
GeoSub growth evidence pipeline. It refreshes no production state and writes a
single provider snapshot with deduplicated daily traffic totals, continuity
diagnostics, page aggregates, and a query row count. Raw query text, API keys,
and OAuth credentials are never written to the snapshot or logs.

## Authentication priority (API Key preferred)

1. **`GEOSUB_BING_API_KEY` (Recommended)**: Uses Bing Webmaster Tools API Key
   authentication (`?siteUrl=...&apikey=...`) against
   `https://ssl.bing.com/webmaster/api.svc/json`. Unlike OAuth refresh tokens,
   API Keys do not silently expire due to token rotation.
2. **`GEOSUB_BING_ACCESS_TOKEN`**: Direct short-lived bearer token (manual debugging only).
3. **OAuth refresh flow** (`GEOSUB_BING_CLIENT_ID`, `GEOSUB_BING_CLIENT_SECRET`,
   `GEOSUB_BING_REFRESH_TOKEN` or `GEOSUB_BING_TOKEN_FILE`): When `GEOSUB_BING_TOKEN_FILE`
   is used, rotated `refresh_token` values returned by Bing are atomically persisted
   with `0600` permissions.

Run locally with an API key:

```sh
GEOSUB_BING_API_KEY='<redacted>' \
GEOSUB_BING_OUTPUT_FILE=/private/path/bing-shadow-snapshot.json \
npm run collect:growth:bing
```

## Production key provisioning & rotation runbook

> Never commit API keys, refresh tokens, or client secrets to Git, PR descriptions,
> snapshots, or logs. All production credential updates require explicit Project Owner
> authorization.

1. **Generate / rotate key**: In Bing Webmaster Tools (`Settings -> API Access -> API Key`),
   generate or regenerate the account API key.
2. **Provision on server**: Update `/etc/geosub/geosub.env` (owned `root:geosub`, mode `0640` or `0600`):
   - Set `GEOSUB_GROWTH_BING_ENABLED=true`
   - Set `GEOSUB_BING_API_KEY=<new_key>`
   - Remove stale `GEOSUB_BING_REFRESH_TOKEN` once API key collection is verified.
3. **Verify collection & historical backfill**:
   - Trigger `sudo systemctl start geosub-growth-bing-shadow.service`
   - Confirm exit status `0` and inspect `/var/lib/geosub/growth/bing-shadow-latest.json`
     metadata (`periodStart`, `periodEnd`, `authMode: "api_key"`, `continuity.gapCount`).
   - `GetRankAndTrafficStats` returns Bing's rolling multi-month daily series, automatically
     backfilling missing daily totals and deduplicating dates.
4. **Rotation cadence**: Rotate the Bing API key every 180 days or immediately on suspected
   exposure by repeating steps 1–3; old keys are invalidated immediately upon regeneration
   in Bing Webmaster Tools.

## Monitoring & alerting

- Both `growth_bing_shadow` and `growth_google_shadow` are registered in
  `ai-price-site/lib/system-task-monitor.ts` (`/admin/system`) and evaluated by
  `ai-price-site/lib/growth-shadow-health.ts` + `daily-operations-brief.ts`.
- Alerts fire on:
  - Consecutive task failures (`failed` runs in `system_task_runs`)
  - Missing or stale snapshot files (`collectedAt` older than 30 hours)
  - Data freshness lag even when exit code is `0` (`periodEnd` older than threshold)
  - Empty daily series or recent daily continuity gaps
