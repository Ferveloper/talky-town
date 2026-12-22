# Shared helpers for the demo scripts. Sourced, never executed. No `set` options here.

DEMO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DEMO_DIR/.env"

die() {
  echo "error: $*" >&2
  exit 1
}

# Reads KEY from .env without sourcing it: values such as the scrypt hash contain `$`.
env_get() {
  [ -f "$ENV_FILE" ] || return 0
  # Drops one pair of surrounding single quotes (DEMO_PASSWORD_HASH='scrypt$...').
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed "s/^'\(.*\)'\$/\1/"
}

# Node is needed only by set-password.sh; fall back to the server's toolchain file.
ensure_node() {
  command -v node >/dev/null 2>&1 && return 0
  # shellcheck disable=SC1091
  [ -f "$HOME/repos/.talkytown-env.sh" ] && . "$HOME/repos/.talkytown-env.sh"
  command -v node >/dev/null 2>&1 || die "node (>= 20) is required."
}

compose_init() {
  command -v docker-compose >/dev/null 2>&1 || die "docker-compose is required."
  [ -f "$ENV_FILE" ] || die "$ENV_FILE not found: run $DEMO_DIR/init-env.sh first."
  PROJECT="${COMPOSE_PROJECT_NAME:-$(env_get COMPOSE_PROJECT_NAME)}"
  PROJECT="${PROJECT:-talkytown-demo}"
  WEB_PORT="${WEB_PORT:-$(env_get WEB_PORT)}"
  WEB_PORT="${WEB_PORT:-3100}"
  # container_name in the compose file is derived from these.
  export COMPOSE_PROJECT_NAME="$PROJECT" WEB_PORT
}

dc() {
  docker-compose --project-directory "$DEMO_DIR" -f "$DEMO_DIR/docker-compose.yml" \
    -p "$PROJECT" --env-file "$ENV_FILE" "$@"
}
