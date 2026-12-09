#!/usr/bin/env bash
set -uo pipefail

ENV_FILE="${GEOSUB_ENV_FILE:-/etc/geosub/geosub.env}"
PINNED_ENV_FILE="$ENV_FILE"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi
ENV_FILE="$PINNED_ENV_FILE"
export GEOSUB_ENV_FILE="$PINNED_ENV_FILE"

DB_CONTAINER="${GEOSUB_DB_CONTAINER:-geosub-postgres}"
DB_NAME="${GEOSUB_DB_NAME:-geosub_app}"
DB_USER="${GEOSUB_DB_USER:-geosub_admin}"
TRIGGER_KIND="${GEOSUB_TASK_TRIGGER:-systemd}"

usage() {
  echo "Usage: $0 <task-key> -- <command> [args...]" >&2
  exit 2
}

[[ $# -ge 3 ]] || usage
TASK_KEY="$1"
shift
[[ "$1" == "--" ]] || usage
shift
[[ $# -gt 0 ]] || usage

if [[ ! "$TASK_KEY" =~ ^[a-z0-9_]+$ ]]; then
  echo "Invalid task key: $TASK_KEY" >&2
  exit 2
fi

if [[ ! "$TRIGGER_KIND" =~ ^[a-z0-9_-]+$ ]]; then
  TRIGGER_KIND="systemd"
fi

psql_value() {
  docker exec "$DB_CONTAINER" \
    psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -qtAX -c "$1"
}

RUN_ID=""
if command -v docker >/dev/null 2>&1; then
  RUN_ID="$(psql_value "
    WITH stale AS (
      UPDATE system_task_runs
      SET
        status = 'failed',
        finished_at = NOW(),
        exit_code = 124,
        error_message = COALESCE(error_message, 'Previous run did not finish before the next scheduler attempt.')
      WHERE task_key = '$TASK_KEY'
        AND status = 'running'
        AND started_at < NOW() - INTERVAL '6 hours'
    ), inserted AS (
      INSERT INTO system_task_runs (task_key, trigger_kind, status)
      VALUES ('$TASK_KEY', '$TRIGGER_KIND', 'running')
      RETURNING id
    )
    SELECT id FROM inserted;
  " 2>/dev/null || true)"
fi

if [[ ! "$RUN_ID" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ ]]; then
  RUN_ID=""
  echo "Warning: could not record the start of system task '$TASK_KEY'." >&2
fi

ERR_FILE="$(mktemp)"
cleanup_err_file() {
  rm -f "$ERR_FILE"
}
trap cleanup_err_file EXIT

set +e
"$@" 2>"$ERR_FILE"
EXIT_CODE=$?
set -e

if [[ -s "$ERR_FILE" ]]; then
  cat "$ERR_FILE" >&2
fi

if [[ -n "$RUN_ID" ]]; then
  if [[ "$EXIT_CODE" -eq 0 ]]; then
    FINISH_SQL="
      UPDATE system_task_runs
      SET status = 'succeeded', finished_at = NOW(), exit_code = 0
      WHERE id = '$RUN_ID'::uuid;
    "
  else
    RAW_ERR="$({ grep -v '^[[:space:]]*$' "$ERR_FILE" || true; } | tail -n 1 | tr '\r\n\t' '   ' | sed -E 's/(apikey|access_token|refresh_token|client_secret|authorization)=[^&[:space:]]+/\1=[REDACTED]/Ig; s/Bearer[[:space:]]+[^[:space:]]+/Bearer [REDACTED]/Ig' | cut -c 1-240)"
    if [[ -z "$RAW_ERR" ]]; then
      RAW_ERR="Process exited with code $EXIT_CODE."
    fi
    ESCAPED_ERR="${RAW_ERR//\'/\'\'}"
    FINISH_SQL="
      UPDATE system_task_runs
      SET
        status = 'failed',
        finished_at = NOW(),
        exit_code = $EXIT_CODE,
        error_message = '$ESCAPED_ERR'
      WHERE id = '$RUN_ID'::uuid;
    "
  fi

  if ! psql_value "$FINISH_SQL" >/dev/null 2>&1; then
    echo "Warning: could not record the result of system task '$TASK_KEY'." >&2
  fi
fi

exit "$EXIT_CODE"

