#!/bin/sh
# One-shot job of the `migrate` image target: waits for PostgreSQL, applies the Prisma
# migrations and runs the idempotent demo seed. The wait covers the short window in which a
# freshly started container cannot resolve or reach the database yet.
set -eu

attempt=0
until node -e '
const url = new URL(process.env.DATABASE_URL);
const socket = require("node:net").connect(Number(url.port || 5432), url.hostname);
socket.setTimeout(3000, () => process.exit(1));
socket.on("connect", () => process.exit(0)).on("error", () => process.exit(1));
'; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    echo "migrate: database not reachable after 60 s" >&2
    exit 1
  fi
  sleep 2
done

node_modules/.bin/prisma migrate deploy --schema prisma/schema.prisma
node_modules/.bin/tsx prisma/seed.ts
