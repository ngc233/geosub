#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${GEOSUB_ENV_FILE:-}"
if [[ -z "$ENV_FILE" ]]; then
  if [[ -f /opt/geosub/releases/task.env ]]; then
    ENV_FILE=/opt/geosub/releases/task.env
  else
    ENV_FILE=/etc/geosub/geosub.env
  fi
fi
if [[ -f "$ENV_FILE" ]]; then
  set -a
  source "$ENV_FILE"
  set +a
fi
if [[ "${GEOSUB_QUOTA_RESET_MONITOR_ENABLED:-false}" != true ]]; then
  echo "Quota reset monitor disabled."
  exit 0
fi
FRONTEND_DIR="${GEOSUB_FRONTEND_DIR:-$(cd "$(dirname "$0")/../../../ai-price-site" && pwd)}"
LOCK_FILE="${GEOSUB_QUOTA_MONITOR_LOCK_FILE:-/var/lib/geosub/quota-monitor/run.lock}"
cd "$FRONTEND_DIR"
exec 9>"$LOCK_FILE"
flock -n 9 || { echo "Quota reset monitor already running."; exit 0; }
if [[ $# -eq 1 && $1 == --dry-run ]]; then
  exec npm run monitor:quota-resets -- --dry-run
fi
if [[ $# -ne 0 ]]; then
  echo "Usage: run-quota-reset-monitor.sh [--dry-run]" >&2
  exit 2
fi
exec npm run monitor:quota-resets
