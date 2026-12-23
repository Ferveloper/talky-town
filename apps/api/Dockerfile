# syntax=docker/dockerfile:1.7
# TalkyTown API (NestJS + Prisma). Build from the monorepo root:
#   docker build -f apps/api/Dockerfile -t talkytown-api .
# Targets: `runtime` (default, last stage) and `migrate` (Prisma CLI + tsx, used by deploy/demo).
# Works on linux/amd64 and linux/arm64: Prisma generates its engines for the architecture the
# image is built on (generator `native` target, OpenSSL 3 from Debian bookworm).

ARG NODE_IMAGE=node:20-bookworm-slim
ARG PNPM_VERSION=9.15.0

FROM ${NODE_IMAGE} AS base
ARG PNPM_VERSION
ENV COREPACK_HOME=/opt/corepack \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    CI=true \
    TURBO_TELEMETRY_DISABLED=1 \
    DO_NOT_TRACK=1
# Prisma detects the OpenSSL version at runtime: without the package it falls back to 1.1.x.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
ARG PNPM_VERSION
RUN corepack enable && corepack prepare "pnpm@${PNPM_VERSION}" --activate
WORKDIR /repo
# Manifests first: the install layer stays cached until dependencies or the Prisma schema change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc .env.example ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/ai-core/package.json packages/ai-core/
COPY apps/api/prisma/schema.prisma apps/api/prisma/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY turbo.json tsconfig.base.json ./
COPY config config
COPY packages packages
COPY apps/api apps/api
RUN pnpm exec turbo run build --filter=@talkytown/api...

# Full copy (devDependencies included): Prisma CLI and tsx for migrations and the seed.
FROM build AS deploy-full
RUN pnpm --filter @talkytown/api deploy /out/api \
    && cd /out/api \
    && /repo/node_modules/.bin/prisma generate --schema prisma/schema.prisma

# Production copy: only runtime dependencies plus the generated Prisma client.
FROM build AS deploy-prod
RUN pnpm --filter @talkytown/api deploy --prod /out/api \
    && cd /out/api \
    && /repo/node_modules/.bin/prisma generate --schema prisma/schema.prisma

# One-shot job (scripts/migrate-and-seed.sh): wait for PostgreSQL, `prisma migrate deploy`,
# idempotent seed. Not meant to stay running.
FROM base AS migrate
ENV NODE_ENV=production HOME=/tmp
WORKDIR /app/apps/api
COPY --from=deploy-full --chown=node:node /out/api ./
USER node
CMD ["sh", "scripts/migrate-and-seed.sh"]

# The API reads ../../../../config/ai-runtime-policy.json relative to dist/config, so the
# image keeps the monorepo layout: /app/apps/api and /app/config.
FROM base AS runtime
ENV NODE_ENV=production API_PORT=3001 HOME=/tmp
WORKDIR /app/apps/api
COPY --from=build --chown=root:root /repo/config /app/config
COPY --from=deploy-prod --chown=node:node /out/api ./
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
