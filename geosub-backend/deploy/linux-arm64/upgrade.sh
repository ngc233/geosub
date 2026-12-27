#!/usr/bin/env bash
set -Eeuo pipefail

# Validate before reading configuration or starting either deployment mode.
if [[ "${1:-}" != "--commit" || ! "${2:-}" =~ ^[a-f0-9]{40}$ ]]; then
  echo "Upgrade requires --commit with an exact 40-character candidate SHA" >&2
  exit 1
fi
if [[ $# -ne 2 ]] && ! { [[ $# -eq 3 && $3 == --prepare-only ]] ||
    [[ $# -eq 4 && $3 == --activate-prepared && $4 =~ ^[0-9]{8}T[0-9]{6}Z-[0-9]{3}$ ]]; }; then
  echo "Upgrade requires an exact 40-character candidate SHA and valid phase arguments" >&2
  exit 1
fi
readonly EXPECTED_CANDIDATE_COMMIT="$2"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run as root: sudo bash deploy/linux-arm64/upgrade.sh"
  exit 1
fi

ENV_FILE="${GEOSUB_ENV_FILE:-/etc/geosub/geosub.env}"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

# rolling-v1 keeps the serving checkout and build intact. No silent downgrade.
case "${GEOSUB_DEPLOY_MODE:-rolling-v1}" in
  rolling-v1) exec node "$(dirname "$0")/rolling-release.mjs" upgrade "$@" ;;
  maintenance-v1)
    [[ $# -eq 2 ]] || { echo "Prepared upgrades require rolling-v1" >&2; exit 1; }
    if [[ -f "${GEOSUB_RELEASE_DIR:-/opt/geosub/releases}/rolling-state.json" ]]; then
      echo "Rolling deployment is already adopted; maintenance mode would target the wrong runtime. Refusing." >&2
      exit 1
    fi
    ;;
  *) echo "Unknown GEOSUB_DEPLOY_MODE" >&2; exit 1 ;;
esac

REPO_DIR="${GEOSUB_REPO_DIR:-}"
if [[ -n "$REPO_DIR" ]]; then
  BACKEND_DIR="${GEOSUB_BACKEND_DIR:-$REPO_DIR/geosub-backend}"
  FRONTEND_DIR="${GEOSUB_FRONTEND_DIR:-$REPO_DIR/ai-price-site}"
else
  BACKEND_DIR="${GEOSUB_BACKEND_DIR:-/opt/geosub/geosub-backend}"
  FRONTEND_DIR="${GEOSUB_FRONTEND_DIR:-/opt/geosub/ai-price-site}"
fi
BRANCH="${GEOSUB_GIT_BRANCH:-main}"
SKIP_GIT_PULL="${GEOSUB_SKIP_GIT_PULL:-false}"
RUN_BACKFILLS="${GEOSUB_RUN_BACKFILLS:-${GEOSUB_RUN_CONTENT_MIGRATIONS:-false}}"
RELEASE_DIR="${GEOSUB_RELEASE_DIR:-/opt/geosub/releases}"
LOGO_STORAGE_DIR="${GEOSUB_LOGO_STORAGE_DIR:-/var/lib/geosub/product-logos}"
APP_STORE_CACHE_DIR="${GEOSUB_APP_STORE_CACHE_DIR:-/var/lib/geosub/app-store-cache}"
BACKUP_DIR="${GEOSUB_BACKUP_DIR:-/opt/geosub/backups}"
DB_NAME="${GEOSUB_DB_NAME:-geosub_app}"
DEPLOYMENT_ID="$(date -u +%Y%m%dT%H%M%SZ)"
ATTEMPT_DIR="$RELEASE_DIR/attempts/$DEPLOYMENT_ID"
ATTEMPT_FILE="$ATTEMPT_DIR/deployment.env"
CURRENT_STEP="initializing"
PREVIOUS_COMMIT="unknown"
TARGET_COMMIT="unknown"
PREVIOUS_BACKEND_COMMIT="unknown"
PREVIOUS_FRONTEND_COMMIT="unknown"
TARGET_BACKEND_COMMIT="unknown"
TARGET_FRONTEND_COMMIT="unknown"
BACKUP_PATH=""
PINNED_COMMIT=""

log() {
  printf '\n==> %s\n' "$1"
}

run_as_geosub() {
  sudo -u geosub bash -lc "$1"
}

repo_commit() {
  local source_dir="$BACKEND_DIR"

  if [[ -n "$REPO_DIR" ]]; then
    source_dir="$REPO_DIR"
  fi

  if [[ -d "$source_dir/.git" ]]; then
    sudo -u geosub git -C "$source_dir" rev-parse HEAD 2>/dev/null || echo unknown
  elif [[ -d "$BACKEND_DIR/.git" ]]; then
    sudo -u geosub git -C "$BACKEND_DIR" rev-parse HEAD 2>/dev/null || echo unknown
  else
    echo unknown
  fi
}

directory_commit() {
  local directory="$1"

  if [[ -d "$directory/.git" ]]; then
    sudo -u geosub git -C "$directory" rev-parse HEAD 2>/dev/null || echo unknown
  else
    echo unknown
  fi
}

write_attempt_state() {
  local status="$1"
  local detail="${2:-}"

  install -d -m 0700 "$ATTEMPT_DIR"
  {
    printf 'GEOSUB_DEPLOYMENT_ID=%q\n' "$DEPLOYMENT_ID"
    printf 'GEOSUB_DEPLOYMENT_STATUS=%q\n' "$status"
    printf 'GEOSUB_DEPLOYMENT_STEP=%q\n' "$CURRENT_STEP"
    printf 'GEOSUB_PREVIOUS_COMMIT=%q\n' "$PREVIOUS_COMMIT"
    printf 'GEOSUB_TARGET_COMMIT=%q\n' "$TARGET_COMMIT"
    printf 'GEOSUB_PREVIOUS_BACKEND_COMMIT=%q\n' "$PREVIOUS_BACKEND_COMMIT"
    printf 'GEOSUB_PREVIOUS_FRONTEND_COMMIT=%q\n' "$PREVIOUS_FRONTEND_COMMIT"
    printf 'GEOSUB_TARGET_BACKEND_COMMIT=%q\n' "$TARGET_BACKEND_COMMIT"
    printf 'GEOSUB_TARGET_FRONTEND_COMMIT=%q\n' "$TARGET_FRONTEND_COMMIT"
    printf 'GEOSUB_BRANCH=%q\n' "$BRANCH"
    printf 'GEOSUB_BACKUP_PATH=%q\n' "$BACKUP_PATH"
    printf 'GEOSUB_DEPLOYMENT_DETAIL=%q\n' "$detail"
    printf 'GEOSUB_DEPLOYMENT_UPDATED_AT=%q\n' "$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
  } > "$ATTEMPT_FILE"
  chmod 0600 "$ATTEMPT_FILE"
  ln -sfn "$ATTEMPT_FILE" "$RELEASE_DIR/latest-attempt.env"
}

start_runtime_services() {
  systemctl start geosub-web.service 2>/dev/null || true
  systemctl start geosub-exchange-rate-sync.timer 2>/dev/null || true
  systemctl start geosub-price-pipeline.timer 2>/dev/null || true
  systemctl start geosub-collector-jobs.timer 2>/dev/null || true
  systemctl start geosub-discovery-scan.timer 2>/dev/null || true
  systemctl start geosub-analytics-aggregation.timer 2>/dev/null || true
  systemctl start geosub-operations-brief.timer 2>/dev/null || true
  systemctl start geosub-db-backup.timer 2>/dev/null || true
  systemctl start geosub-event-retention.timer 2>/dev/null || true
}

deployment_failed() {
  local exit_code="$1"
  local failed_line="$2"

  trap - ERR
  set +e
  write_attempt_state "failed" "exit_code=$exit_code line=$failed_line"
  start_runtime_services
  printf '\nDeployment failed during step: %s\n' "$CURRENT_STEP" >&2
  printf 'Attempt evidence: %s\n' "$ATTEMPT_FILE" >&2
  printf 'Previous commit: %s\n' "$PREVIOUS_COMMIT" >&2
  printf 'Target commit: %s\n' "$TARGET_COMMIT" >&2
  printf 'Verified backup: %s\n' "${BACKUP_PATH:-not-created}" >&2
  printf 'Runtime services were restarted on a best-effort basis. Inspect the evidence before any rollback.\n' >&2
  exit "$exit_code"
}

ensure_repo() {
  local dir="$1"
  if [[ ! -d "$dir" ]]; then
    echo "Directory not found: $dir"
    exit 1
  fi
  if [[ ! -d "$dir/.git" && "$SKIP_GIT_PULL" != "true" ]]; then
    echo "Git repository not found in $dir. Set GEOSUB_SKIP_GIT_PULL=true to upgrade from already-copied files."
    exit 1
  fi
}

git_update() {
  local dir="$1"
  if [[ "$SKIP_GIT_PULL" == "true" ]]; then
    echo "Skipping git pull for $dir."
    return
  fi

  run_as_geosub "cd '$dir' && git checkout '$BRANCH' && git merge --ff-only '$PINNED_COMMIT'"
}

preflight_release_version() {
  # Fail before stopping services, taking a backup, or mutating the checkout.
  # Separate legacy repositories cannot prove a synchronized release identity.
  if [[ -z "$REPO_DIR" ]]; then
    echo "Version gate requires GEOSUB_REPO_DIR pointing to the monorepo."
    return 1
  fi
  if [[ ! -f "$RELEASE_DIR/current.env" ]]; then
    echo "Successful release record missing: $RELEASE_DIR/current.env. Reconcile it before upgrading."
    return 1
  fi
  if [[ -n "$(sudo -u geosub git -C "$REPO_DIR" status --porcelain --untracked-files=normal)" ]]; then
    echo "Release checkout must be clean before upgrading."
    return 1
  fi
  if [[ "$SKIP_GIT_PULL" != "true" ]]; then
    sudo -u geosub git -C "$REPO_DIR" fetch origin "$BRANCH"
    PINNED_COMMIT="$(sudo -u geosub git -C "$REPO_DIR" rev-parse FETCH_HEAD)"
    sudo -u geosub git -C "$REPO_DIR" merge-base --is-ancestor HEAD "$PINNED_COMMIT"
  else
    PINNED_COMMIT="$(sudo -u geosub git -C "$REPO_DIR" rev-parse HEAD)"
  fi
  if [[ "$PINNED_COMMIT" != "$EXPECTED_CANDIDATE_COMMIT" ]]; then
    echo "Candidate commit mismatch: expected $EXPECTED_CANDIDATE_COMMIT; fetched $PINNED_COMMIT" >&2
    return 1
  fi
  node "$REPO_DIR/scripts/check-release-version.mjs" --root "$REPO_DIR" \
    --ref "$PINNED_COMMIT" --current "$RELEASE_DIR/current.env"
}

record_release() {
  local version="unknown"
  local commit="unknown"
  local source_dir="$BACKEND_DIR"

  if [[ -n "$REPO_DIR" ]]; then
    source_dir="$REPO_DIR"
  fi

  if [[ -f "$source_dir/VERSION" ]]; then
    version="$(tr -d '[:space:]' < "$source_dir/VERSION")"
  elif [[ -f "$(dirname "$BACKEND_DIR")/VERSION" ]]; then
    version="$(tr -d '[:space:]' < "$(dirname "$BACKEND_DIR")/VERSION")"
  fi

  if [[ -d "$source_dir/.git" ]]; then
    commit="$(sudo -u geosub git -C "$source_dir" rev-parse --short HEAD 2>/dev/null || echo unknown)"
  elif [[ -d "$BACKEND_DIR/.git" ]]; then
    commit="$(sudo -u geosub git -C "$BACKEND_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)"
  fi

  mkdir -p "$RELEASE_DIR"
  cat > "$RELEASE_DIR/current.env" <<EOF
GEOSUB_VERSION=$version
GEOSUB_COMMIT=$commit
GEOSUB_BRANCH=$BRANCH
GEOSUB_DEPLOYED_AT=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
EOF
  printf '%s version=%s commit=%s branch=%s\n' "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$version" "$commit" "$BRANCH" >> "$RELEASE_DIR/history.log"
  echo "Recorded release: version=$version commit=$commit"
}

log "Checking project directories"
if [[ -n "$REPO_DIR" ]]; then
  ensure_repo "$REPO_DIR"
  if [[ ! -d "$BACKEND_DIR" ]]; then
    echo "Directory not found: $BACKEND_DIR"
    exit 1
  fi
  if [[ ! -d "$FRONTEND_DIR" ]]; then
    echo "Directory not found: $FRONTEND_DIR"
    exit 1
  fi
else
  ensure_repo "$BACKEND_DIR"
  ensure_repo "$FRONTEND_DIR"
fi

log "Checking release version before downtime"
preflight_release_version

mkdir -p "$RELEASE_DIR"
PREVIOUS_COMMIT="$(repo_commit)"
TARGET_COMMIT="$PREVIOUS_COMMIT"
if [[ -n "$REPO_DIR" ]]; then
  PREVIOUS_BACKEND_COMMIT="$PREVIOUS_COMMIT"
  PREVIOUS_FRONTEND_COMMIT="$PREVIOUS_COMMIT"
else
  PREVIOUS_BACKEND_COMMIT="$(directory_commit "$BACKEND_DIR")"
  PREVIOUS_FRONTEND_COMMIT="$(directory_commit "$FRONTEND_DIR")"
fi
TARGET_BACKEND_COMMIT="$PREVIOUS_BACKEND_COMMIT"
TARGET_FRONTEND_COMMIT="$PREVIOUS_FRONTEND_COMMIT"
write_attempt_state "started" "pre-deploy checks complete"
trap 'deployment_failed "$?" "$LINENO"' ERR

CURRENT_STEP="persistent_storage"
write_attempt_state "running"
log "Preparing persistent article image and product logo storage"
ARTICLE_IMAGE_DIR="${GEOSUB_ARTICLE_IMAGE_DIR:-/var/lib/geosub/article-images}"
if [[ ! -d "$ARTICLE_IMAGE_DIR" ]]; then
  install -d -m 0750 -o geosub -g geosub "$ARTICLE_IMAGE_DIR"
fi

install -d -m 0755 -o geosub -g geosub "$LOGO_STORAGE_DIR"
log "Preparing rate-limited App Store response cache"
install -d -m 0750 -o geosub -g geosub "$APP_STORE_CACHE_DIR"

# Persistently pause hot publication before changing the running application.
# Never reopen automatically: candidate/public readback must pass first.
if [[ -f "$FRONTEND_DIR/scripts/content-deploy-fence.cjs" ]]; then
  node "$FRONTEND_DIR/scripts/content-deploy-fence.cjs" upgrade
fi

CURRENT_STEP="stop_runtime"
write_attempt_state "running"
log "Stopping timers and web service"
systemctl stop geosub-price-pipeline.timer 2>/dev/null || true
systemctl stop geosub-collector-jobs.timer 2>/dev/null || true
systemctl stop geosub-discovery-scan.timer 2>/dev/null || true
systemctl stop geosub-exchange-rate-sync.timer 2>/dev/null || true
systemctl stop geosub-analytics-aggregation.timer 2>/dev/null || true
systemctl stop geosub-operations-brief.timer 2>/dev/null || true
systemctl stop geosub-db-backup.timer 2>/dev/null || true
systemctl stop geosub-event-retention.timer 2>/dev/null || true
systemctl stop geosub-web.service 2>/dev/null || true

CURRENT_STEP="database_backup"
write_attempt_state "running"
log "Creating database backup"
bash "$BACKEND_DIR/deploy/linux-arm64/db-backup.sh"
BACKUP_PATH="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${DB_NAME}_*.dump" -printf '%T@ %p\n' | sort -nr | sed -n '1p' | cut -d ' ' -f2-)"
if [[ -z "$BACKUP_PATH" || ! -f "$BACKUP_PATH.sha256" ]]; then
  echo "Verified deployment backup was not found after backup completed."
  exit 1
fi
sha256sum -c "$BACKUP_PATH.sha256" >/dev/null
write_attempt_state "running" "verified backup created"

CURRENT_STEP="source_update"
write_attempt_state "running"
if [[ -n "$REPO_DIR" ]]; then
  log "Updating repository"
  git_update "$REPO_DIR"
else
  log "Updating backend repository"
  git_update "$BACKEND_DIR"

  log "Updating frontend repository"
  git_update "$FRONTEND_DIR"
fi
TARGET_COMMIT="$(repo_commit)"
if [[ "$TARGET_COMMIT" != "$PINNED_COMMIT" ]]; then
  echo "Checkout differs from the version-checked release commit."
  false
fi
node "$REPO_DIR/scripts/check-release-version.mjs" --root "$REPO_DIR" --current "$RELEASE_DIR/current.env"
if [[ -n "$REPO_DIR" ]]; then
  TARGET_BACKEND_COMMIT="$TARGET_COMMIT"
  TARGET_FRONTEND_COMMIT="$TARGET_COMMIT"
else
  TARGET_BACKEND_COMMIT="$(directory_commit "$BACKEND_DIR")"
  TARGET_FRONTEND_COMMIT="$(directory_commit "$FRONTEND_DIR")"
fi
write_attempt_state "running" "source updated"

CURRENT_STEP="dependencies_and_build"
write_attempt_state "running"
log "Installing backend tool dependencies"
run_as_geosub "cd '$BACKEND_DIR' && npm ci --omit=dev"

log "Installing frontend dependencies and building Next.js"
run_as_geosub "set -a && source '$ENV_FILE' && set +a && cd '$FRONTEND_DIR' && npm ci && npx prisma generate && npm run build"

CURRENT_STEP="database_migrations"
write_attempt_state "running"
log "Applying schema-only database migrations"
bash "$BACKEND_DIR/deploy/linux-arm64/db-apply-sql.sh" schema

log "Preparing Prisma baseline compatibility"
run_as_geosub "set -a && source '$ENV_FILE' && set +a && cd '$FRONTEND_DIR' && node scripts/prepare-prisma-baseline.cjs"

log "Applying Prisma database migrations"
run_as_geosub "set -a && source '$ENV_FILE' && set +a && cd '$FRONTEND_DIR' && npx prisma migrate deploy"

if [[ "$RUN_BACKFILLS" == "true" ]]; then
  log "Applying explicit database backfills"
  bash "$BACKEND_DIR/deploy/linux-arm64/db-apply-sql.sh" backfill
else
  echo "Backfills skipped. Set GEOSUB_RUN_BACKFILLS=true only for an intentional data/bootstrap pass."
fi

CURRENT_STEP="product_logos"
write_attempt_state "running"
log "Synchronizing persistent product logos"
run_as_geosub "set -a && source '$ENV_FILE' && set +a && export NODE_ENV=production GEOSUB_LOGO_STORAGE_DIR='$LOGO_STORAGE_DIR' && cd '$FRONTEND_DIR' && npm run sync:logos"

CURRENT_STEP="systemd_units"
write_attempt_state "running"
log "Refreshing systemd units"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/run-system-task.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/run-price-pipeline.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/run-collector-jobs.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/run-discovery-scan.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/run-exchange-rate-sync.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/run-analytics-aggregation.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/run-event-retention.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/db-backup.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/post-deploy-check.sh"
chmod +x "$BACKEND_DIR/deploy/linux-arm64/rollback.sh"
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-web.service" /etc/systemd/system/geosub-web.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-exchange-rate-sync.service" /etc/systemd/system/geosub-exchange-rate-sync.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-exchange-rate-sync.timer" /etc/systemd/system/geosub-exchange-rate-sync.timer
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-price-pipeline.service" /etc/systemd/system/geosub-price-pipeline.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-price-pipeline.timer" /etc/systemd/system/geosub-price-pipeline.timer
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-collector-jobs.service" /etc/systemd/system/geosub-collector-jobs.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-collector-jobs.timer" /etc/systemd/system/geosub-collector-jobs.timer
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-discovery-scan.service" /etc/systemd/system/geosub-discovery-scan.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-discovery-scan.timer" /etc/systemd/system/geosub-discovery-scan.timer
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-analytics-aggregation.service" /etc/systemd/system/geosub-analytics-aggregation.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-analytics-aggregation.timer" /etc/systemd/system/geosub-analytics-aggregation.timer
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-operations-brief.service" /etc/systemd/system/geosub-operations-brief.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-operations-brief.timer" /etc/systemd/system/geosub-operations-brief.timer
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-db-backup.service" /etc/systemd/system/geosub-db-backup.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-db-backup.timer" /etc/systemd/system/geosub-db-backup.timer
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-event-retention.service" /etc/systemd/system/geosub-event-retention.service
install -m 0644 "$BACKEND_DIR/deploy/linux-arm64/systemd/geosub-event-retention.timer" /etc/systemd/system/geosub-event-retention.timer
systemctl daemon-reload
systemctl enable geosub-web.service
systemctl enable geosub-exchange-rate-sync.timer
systemctl enable geosub-price-pipeline.timer
systemctl enable geosub-collector-jobs.timer
systemctl enable geosub-discovery-scan.timer
systemctl enable geosub-analytics-aggregation.timer
systemctl enable geosub-operations-brief.timer
systemctl enable geosub-db-backup.timer
systemctl enable geosub-event-retention.timer

CURRENT_STEP="database_smoke_check"
write_attempt_state "running"
log "Running database smoke check"
bash "$BACKEND_DIR/deploy/linux-arm64/db-smoke-check.sh"

CURRENT_STEP="service_start"
write_attempt_state "running"
log "Starting services"
start_runtime_services

log "Checking collector runner startup"
systemctl reset-failed geosub-collector-jobs.service 2>/dev/null || true
run_as_geosub "set -a && source '$ENV_FILE' && set +a && bash '$BACKEND_DIR/deploy/linux-arm64/run-collector-jobs.sh' -DryRun"

log "Refreshing exchange rates once"
systemctl start geosub-exchange-rate-sync.service 2>/dev/null || true

log "Refreshing analytics aggregates once"
systemctl start geosub-analytics-aggregation.service 2>/dev/null || true

CURRENT_STEP="post_deploy_health"
write_attempt_state "running"
log "Running post-deploy check"
bash "$BACKEND_DIR/deploy/linux-arm64/post-deploy-check.sh"

CURRENT_STEP="release_record"
write_attempt_state "running"
log "Recording deployed version"
record_release

CURRENT_STEP="complete"
write_attempt_state "succeeded" "all deployment gates passed"
trap - ERR

log "Upgrade complete"
systemctl --no-pager --full status geosub-web.service || true
