FROM node:26.13.1-alpine AS build

WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web-bbs/package.json apps/web-bbs/package.json
COPY common/package.json common/package.json

RUN --mount=type=cache,id=web-bbs-pnpm-store,target=/pnpm/store \
    npm install --global pnpm@12.23.0 \
    && pnpm config set store-dir /pnpm/store \
    && pnpm install --filter @bass/web-bbs --frozen-lockfile

COPY apps/web-bbs apps/web-bbs
COPY common common
COPY scripts scripts

# The generated BFF SDK remains owned by Bass and is supplied as a named build context.
COPY --from=bass-sdk src \
  /workspace/bass-sdk/common/proto/gen-sdk/typescript-fetch/bff_bbs/src

RUN BASS_REPO=/workspace/bass-sdk pnpm --filter @bass/web-bbs build \
    && pnpm deploy --legacy --filter @bass/web-bbs --prod /runtime \
    && pnpm store prune

FROM node:26.13.1-alpine

WORKDIR /app

COPY --from=build /runtime/node_modules ./node_modules
COPY --from=build /workspace/apps/web-bbs/dist ./dist

ENV PORT=2324
ENV TZ=Asia/Shanghai

EXPOSE 2324

CMD ["node", "dist/server/index.mjs"]
