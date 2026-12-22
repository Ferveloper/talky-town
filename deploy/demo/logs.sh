#!/usr/bin/env bash
# Follows the demo logs. Usage: ./logs.sh [service...]   e.g. ./logs.sh api web
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
compose_init
exec docker-compose --project-directory "$DEMO_DIR" -f "$DEMO_DIR/docker-compose.yml" \
  -p "$PROJECT" --env-file "$ENV_FILE" logs --follow --tail=100 "$@"
