FROM node:26.13.1-alpine AS build

WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web-bbs-admin/package.json apps/web-bbs-admin/package.json

RUN --mount=type=cache,id=web-bbs-admin-pnpm-store,target=/pnpm/store \
    npm install --global pnpm@12.23.0 \
    && pnpm config set store-dir /pnpm/store \
    && pnpm install --filter @bass/web-bbs-admin --frozen-lockfile

COPY apps/web-bbs-admin apps/web-bbs-admin

RUN pnpm --filter @bass/web-bbs-admin build

FROM caddy:2.10-alpine

COPY apps/web-bbs-admin/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /workspace/apps/web-bbs-admin/dist /srv

EXPOSE 80
