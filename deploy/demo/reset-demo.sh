#!/usr/bin/env bash
# Wipes everything the shared demo adult owns (profiles, sessions, XP, badges, provider settings)
# and re-seeds it, between evaluations. The database itself and the schema are kept.
# Usage: ./reset-demo.sh [--yes]
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
compose_init

if [ "${1:-}" != "--yes" ]; then
  read -r -p "Delete ALL data of the demo adult in project '$PROJECT' and re-seed? Type 'reset' to continue: " answer
  [ "$answer" = "reset" ] || die "aborted."
fi

# Runs in the one-shot migrate image (it carries tsx and the Prisma client); the stack stays up.
dc run --rm -e DEMO_RESET_CONFIRM=yes migrate node_modules/.bin/tsx prisma/reset-demo.ts
