#!/usr/bin/env bash
# Stops and removes the demo containers and network; the database volume is kept.
# Usage: ./down.sh            stop, keep data
#        ./down.sh --purge    also delete the database volume (all demo data)
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
compose_init
case "${1:-}" in
  "") dc down --remove-orphans ;;
  --purge) dc down --remove-orphans --volumes ;;
  *) die "usage: $0 [--purge]" ;;
esac
