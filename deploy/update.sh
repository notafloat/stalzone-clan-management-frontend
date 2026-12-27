#!/usr/bin/env bash
# Updates the site on the server to the last commit, building on this PC (see "If only
# VM.Standard.E2.1.Micro is available" in DEPLOY.md). Run in Git Bash, with Docker running:
#
#   SERVER=ubuntu@SERVER_IP KEY=~/.ssh/your.key deploy/update.sh
#   SERVER=ubuntu@SERVER_IP KEY=~/.ssh/your.key deploy/update.sh --rollback
#
# Before it changes anything, it saves the database and keeps the running images as "previous",
# which --rollback brings back. Migrations stay applied after a rollback.
set -euo pipefail
cd "$(dirname "$0")/.."

server="${SERVER:?Set SERVER, such as SERVER=ubuntu@203.0.113.5}"
ssh_options=(-o BatchMode=yes -o ServerAliveInterval=30)
if [ -n "${KEY:-}" ]; then ssh_options+=(-i "$KEY"); fi
compose="docker compose -f compose.prod.yaml"

remote() { ssh "${ssh_options[@]}" "$server" "$@"; }
step() { printf '\n== %s\n' "$1"; }

check() {
  step "Checking"
  # The tracker's first call can fail while the app is still starting.
  sleep 15
  remote "cd ~/mozg && $compose ps -a --format '{{.Service}}: {{.Status}}'"
  local domain
  domain="$(remote "grep -E '^DOMAIN=' ~/mozg/.env | tail -n 1 | cut -d= -f2- | tr -d '\r\"'")"
  local failed=0
  for path in / /members /kv /squads; do
    local status
    status="$(curl -s -o /dev/null -m 60 -w '%{http_code}' "https://$domain$path" || true)"
    echo "$status https://$domain$path"
    [ "$status" = "200" ] || failed=1
  done
  if [ "$failed" = 1 ]; then
    echo "Some pages don't open. Logs: ssh to the server, then cd ~/mozg && $compose logs --tail=50 app" >&2
    echo "To go back: deploy/update.sh --rollback" >&2
    exit 1
  fi
}

if [ "${1:-}" = "--rollback" ]; then
  step "Rolling back to the previous images"
  remote "cd ~/mozg && docker tag mozg-app:previous mozg-app:latest \
    && docker tag mozg-migrate:previous mozg-migrate:latest \
    && $compose up -d --no-build"
  echo "The sources on the server stay those of the newer version. The next update replaces them."
  check
  exit 0
fi

commit="$(git rev-parse --short HEAD)"
if [ -n "$(git status --porcelain)" ]; then
  echo "Not committed changes are left out: this deploys $commit as it was committed."
fi

step "Building $commit"
source_dir="$(mktemp -d)"
trap 'rm -rf "$source_dir"' EXIT
git archive --format=tar HEAD | tar -x -C "$source_dir"
docker build -q --target migrator -t mozg-migrate "$source_dir"
docker build -q --target runner -t mozg-app "$source_dir"

step "Saving the database"
remote "set -euo pipefail; cd ~/mozg && mkdir -p backups
  file=backups/before-update-\$(date +%F-%H%M).sql.gz
  $compose exec -T db pg_dump -U stalzone --clean --if-exists stalzone_clan | gzip >\"\$file\"
  gunzip -t \"\$file\" && ls -lh \"\$file\"
  find backups -name 'before-update-*.sql.gz' -mtime +30 -delete
  docker tag mozg-app:latest mozg-app:previous
  docker tag mozg-migrate:latest mozg-migrate:previous"

step "Uploading the images (about 360 MB)"
docker save mozg-app:latest mozg-migrate:latest | gzip | remote "gunzip | docker load"

step "Starting"
caddyfile="deploy/Caddyfile"
caddy_before="$(remote "cd ~/mozg && sha256sum $caddyfile" || true)"
git archive --format=tar HEAD | remote "tar -x -C ~/mozg"
# Docker would make this folder as root, and nothing could be uploaded to it later.
remote "cd ~/mozg && mkdir -p map3d && $compose up -d --no-build"
if [ "$(remote "cd ~/mozg && sha256sum $caddyfile")" != "$caddy_before" ]; then
  # Caddy reads its settings only when it starts.
  remote "cd ~/mozg && $compose restart caddy"
fi

check
echo
echo "Updated to $commit."
