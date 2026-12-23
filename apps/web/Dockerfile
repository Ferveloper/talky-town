# syntax=docker/dockerfile:1.7
# TalkyTown web (Next.js standalone output). Build from the monorepo root:
#   docker build -f apps/web/Dockerfile -t talkytown-web .
# Works on linux/amd64 and linux/arm64. Runtime configuration (TALKYTOWN_API_URL, WEB_APP_ORIGIN,
# BFF_*_TIMEOUT_MS) is read from the environment at start, never baked into the image.

ARG NODE_IMAGE=node:24-bookworm-slim
ARG PNPM_VERSION=9.15.0

FROM ${NODE_IMAGE} AS base
ARG PNPM_VERSION
ENV COREPACK_HOME=/opt/corepack \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    CI=true \
    TURBO_TELEMETRY_DISABLED=1 \
    DO_NOT_TRACK=1
# The root postinstall runs the Prisma CLI, which needs OpenSSL to pick its migration engine.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
ARG PNPM_VERSION
RUN corepack enable && corepack prepare "pnpm@${PNPM_VERSION}" --activate
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc .env.example ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/ai-core/package.json packages/ai-core/
COPY apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma/schema.prisma apps/api/prisma/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY turbo.json tsconfig.base.json ./
COPY packages packages
COPY apps/web apps/web
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN pnpm exec turbo run build --filter=@talkytown/web...

FROM base AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
# Standalone keeps the monorepo layout (outputFileTracingRoot): the server is apps/web/server.js.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
