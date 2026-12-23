#!/usr/bin/env bash
# Deploys the demo stack at a git ref. Idempotent: run it again for a new ref or to repair.
# Usage: ./deploy.sh <git-ref>
#   TALKYTOWN_DEMO_DIR  working clone the stack is built from (default ~/repos/talkytown-demo)
#   TALKYTOWN_SRC       repository the clone is created from (default: the repo of this script)
# First run: creates the clone, then stops asking for ./init-env.sh and ./set-password.sh.
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

SRC_DIR="${TALKYTOWN_SRC:-$(git -C "$DEMO_DIR" rev-parse --show-toplevel 2>/dev/null || echo "$HOME/repos/talky-town")}"
TARGET_DIR="${TALKYTOWN_DEMO_DIR:-$HOME/repos/talkytown-demo}"

step() { printf '\n==> %s\n' "$*"; }

checkout_ref() {
  local ref="$1" resolved
  if [ ! -d "$TARGET_DIR/.git" ]; then
    step "Creating the deployment clone $TARGET_DIR from $SRC_DIR"
    [ ! -e "$TARGET_DIR" ] || [ -z "$(ls -A "$TARGET_DIR")" ] || die "$TARGET_DIR exists and is not a git clone."
    git clone --quiet "$SRC_DIR" "$TARGET_DIR"
  fi
  step "Checking out $ref in $TARGET_DIR"
  git -C "$TARGET_DIR" fetch --quiet --tags --prune origin || echo "warning: fetch failed, using local refs" >&2
  git -C "$TARGET_DIR" diff --quiet HEAD -- || die "$TARGET_DIR has uncommitted tracked changes."
  # Prefer the remote branch: the clone's own local branch can be stale. Tags and SHAs fall through.
  for candidate in "origin/$ref" "$ref"; do
    if resolved="$(git -C "$TARGET_DIR" rev-parse --verify --quiet "$candidate^{commit}")"; then
      git -C "$TARGET_DIR" checkout --quiet --detach "$resolved"
      return 0
    fi
  done
  die "git ref '$ref' not found in $TARGET_DIR (is it pushed to $SRC_DIR?)."
}

wait_healthy() {
  local service="$1" timeout="$2" name status waited=0
  name="${PROJECT}-${service}"
  while [ "$waited" -lt "$timeout" ]; do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$name" 2>/dev/null || echo missing)"
    case "$status" in
      healthy) echo "  $service: healthy"; return 0 ;;
      exited | dead | missing) echo "  $service: $status" >&2; return 1 ;;
    esac
    sleep 3
    waited=$((waited + 3))
  done
  echo "  $service: still '$status' after ${timeout}s" >&2
  return 1
}

main() {
  local ref="${1:-}"
  [ -n "$ref" ] || die "usage: $0 <git-ref>"
  command -v git >/dev/null 2>&1 || die "git is required."
  command -v curl >/dev/null 2>&1 || die "curl is required."

  checkout_ref "$ref"
  # From here on, use the checked-out copy of the stack (its scripts may differ from this one).
  DEMO_DIR="$TARGET_DIR/deploy/demo"
  ENV_FILE="$DEMO_DIR/.env"
  [ -f "$DEMO_DIR/docker-compose.yml" ] || die "$DEMO_DIR/docker-compose.yml not found at $ref."
  [ -f "$ENV_FILE" ] || die "$ENV_FILE not found. Run $DEMO_DIR/init-env.sh [public-origin] and $DEMO_DIR/set-password.sh, then deploy again."
  compose_init
  if [ "$(env_get DEMO_AUTH_MODE)" = "password" ] && [ -z "$(env_get DEMO_PASSWORD_HASH)" ]; then
    die "DEMO_PASSWORD_HASH is empty: run $DEMO_DIR/set-password.sh first."
  fi

  local commit
  commit="$(git -C "$TARGET_DIR" log -1 --format='%h %s')"

  step "Kokoro models (verified by checksum, downloaded only if missing)"
  mkdir -p "$DEMO_DIR/models"
  if command -v uv >/dev/null 2>&1; then
    (cd "$TARGET_DIR/apps/speech" && uv run --no-project python scripts/download_models.py kokoro --dir "$DEMO_DIR/models")
  else
    (cd "$TARGET_DIR/apps/speech" && python3 scripts/download_models.py kokoro --dir "$DEMO_DIR/models")
  fi
  # The sidecar runs as another user: models downloaded under a strict umask must stay readable.
  chmod -R a+rX "$DEMO_DIR/models"

  step "Building images"
  # Package downloads inside rootless podman builds sometimes fail on transient DNS errors:
  # layers already built are cached, so a retry only repeats the failed step.
  local build_attempt
  for build_attempt in 1 2 3; do
    dc build && break
    [ "$build_attempt" -lt 3 ] || die "image build failed after 3 attempts."
    echo "build failed (attempt $build_attempt/3), retrying in 10 s" >&2
    sleep 10
  done

  step "Starting the stack (postgres, migrations and seed, api, web, speech)"
  dc up -d --remove-orphans || {
    echo "docker-compose up failed; migrate logs:" >&2
    dc logs --tail=40 migrate >&2 || true
    exit 1
  }
  migrate_exit="$(docker inspect --format '{{.State.ExitCode}}' "${PROJECT}-migrate" 2>/dev/null || echo missing)"
  [ "$migrate_exit" = "0" ] || { dc logs --tail=40 migrate >&2 || true; die "migrate exited with $migrate_exit."; }

  step "Waiting for health"
  local failed=0
  for service in postgres api web; do
    wait_healthy "$service" 180 || failed=1
  done
  # Voices are optional: a failing sidecar degrades to browser voices, it does not fail the deploy.
  wait_healthy speech 120 || echo "warning: speech sidecar not healthy (avatars fall back to browser voices)" >&2
  if [ "$failed" -ne 0 ]; then
    dc ps >&2 || true
    dc logs --tail=40 api web >&2 || true
    die "stack is not healthy."
  fi

  step "Smoke test"
  local url="http://127.0.0.1:${WEB_PORT}" code=000 attempt
  for attempt in 1 2 3 4 5 6 7 8 9 10; do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$url/login" || true)"
    [ "$code" = "200" ] && break
    sleep 3
  done
  [ "$code" = "200" ] || die "GET $url/login returned $code."
  echo "  GET $url/login -> $code"

  step "Deployed commit"
  echo "$commit"
  echo "Local URL: $url   (public origin: $(env_get WEB_APP_ORIGIN))"
}

main "$@"; exit $?
