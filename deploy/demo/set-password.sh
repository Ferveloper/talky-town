#!/usr/bin/env bash
# Prompts twice (no echo) for the demo password and stores only its scrypt hash in .env.
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[ -f "$ENV_FILE" ] || die "$ENV_FILE not found: run ./init-env.sh first."
[ -t 0 ] || die "run this script from an interactive terminal."
ensure_node

read -rs -p "Demo password: " password
echo
read -rs -p "Repeat password: " repeat
echo
[ "$password" = "$repeat" ] || die "passwords do not match."
[ "${#password}" -ge 12 ] || die "use at least 12 characters."
unset repeat

hash="$(printf '%s' "$password" | node "$DEMO_DIR/hash-password.mjs")"
unset password
[ -n "$hash" ] || die "could not compute the hash."

umask 077
tmp="$(mktemp "$ENV_FILE.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
# ENVIRON keeps `$` and `/` in the hash literal (awk -v and sed would mangle them). The value is
# written in single quotes (\047): docker-compose and dotenv tooling then never expand the `$`.
HASH="$hash" awk '
  /^DEMO_PASSWORD_HASH=/ { print "DEMO_PASSWORD_HASH=\047" ENVIRON["HASH"] "\047"; done = 1; next }
  { print }
  END { if (!done) print "DEMO_PASSWORD_HASH=\047" ENVIRON["HASH"] "\047" }
' "$ENV_FILE" >"$tmp"
chmod 600 "$tmp"
mv "$tmp" "$ENV_FILE"
trap - EXIT

echo "DEMO_PASSWORD_HASH updated in $ENV_FILE (the password itself is not stored)."
echo "Apply it with ./deploy.sh <git-ref> (it recreates the API with the new value)."
