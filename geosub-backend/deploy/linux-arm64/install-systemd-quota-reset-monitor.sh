#!/usr/bin/env bash
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run this installer manually as root." >&2
  exit 1
fi
here="$(cd "$(dirname "$0")" && pwd)"
RELEASE_DIR="${GEOSUB_RELEASE_DIR:-/opt/geosub/releases}"
RELEASE_DIR="${RELEASE_DIR%/}"
unit=geosub-quota-reset-monitor
service="$here/systemd/$unit.service"

if [[ -d "$RELEASE_DIR/live/geosub-backend" ]]; then
  # Match rolling-release-lib.mjs safePath before interpolating into the unit.
  if [[ ! "$RELEASE_DIR" =~ ^/[a-zA-Z0-9_./-]+$ || "/$RELEASE_DIR/" == */../* ]]; then
    echo "Unsafe release directory." >&2
    exit 1
  fi
  rendered="$(mktemp)"
  trap 'rm -f -- "$rendered"' EXIT
  sed -e "s|/opt/geosub/geosub-backend|$RELEASE_DIR/live/geosub-backend|g" \
      -e "/^\\[Service\\]$/a Environment=GEOSUB_ENV_FILE=$RELEASE_DIR/task.env" \
      "$service" > "$rendered"
  service="$rendered"
fi

install -d -m 0750 -o geosub -g geosub /var/lib/geosub/quota-monitor
install -m 0644 "$service" "/etc/systemd/system/$unit.service"
install -m 0644 "$here/systemd/$unit.timer" "/etc/systemd/system/$unit.timer"
systemctl daemon-reload
systemctl enable geosub-quota-reset-monitor.timer
echo "Installed. After configuring the environment, start geosub-quota-reset-monitor.timer manually."
