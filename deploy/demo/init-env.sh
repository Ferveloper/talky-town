#!/usr/bin/env bash
# Creates deploy/demo/.env (mode 600) with random secrets. Refuses to overwrite an existing one.
# Usage: ./init-env.sh [public-origin]     e.g. ./init-env.sh https://demo.example.ts.net
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[ ! -e "$ENV_FILE" ] || die "$ENV_FILE already exists; remove it deliberately to regenerate (this rotates every secret)."
command -v openssl >/dev/null 2>&1 || die "openssl is required."

origin="${1:-}"
if [ -n "$origin" ]; then
  case "$origin" in
    http://* | https://*) origin="${origin%/}" ;;
    *) die "public origin must start with http:// or https://" ;;
  esac
fi

umask 077
jwt_secret="$(openssl rand -hex 32)"
postgres_password="$(openssl rand -hex 24)"
speech_token="$(openssl rand -hex 32)"

# Fill the template line by line; `noclobber` makes the redirect fail if .env appeared meanwhile.
(
  set -o noclobber
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      JWT_SECRET=*) echo "JWT_SECRET=$jwt_secret" ;;
      POSTGRES_PASSWORD=*) echo "POSTGRES_PASSWORD=$postgres_password" ;;
      SPEECH_SERVICE_TOKEN=*) echo "SPEECH_SERVICE_TOKEN=$speech_token" ;;
      DATABASE_URL=*) echo "DATABASE_URL=postgresql://talkytown:${postgres_password}@postgres:5432/talkytown?schema=public" ;;
      WEB_APP_ORIGIN=* | API_CORS_ORIGIN=*)
        if [ -n "$origin" ]; then echo "${line%%=*}=$origin"; else echo "$line"; fi
        ;;
      *) echo "$line" ;;
    esac
  done <"$DEMO_DIR/.env.example" >"$ENV_FILE"
)
chmod 600 "$ENV_FILE"

echo "Created $ENV_FILE (mode 600) with fresh random secrets."
echo "Next: ./set-password.sh   (sets the demo password hash)"
[ -n "$origin" ] || echo "Then edit WEB_APP_ORIGIN and API_CORS_ORIGIN to the public URL before exposing the demo."
