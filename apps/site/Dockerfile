# docs.mondarth.com's image: the SvelteKit server (`node build/index.js`, the default), the migrations
# (`node build/migrate.js`) and the keys command (`node build/keys.js`). Built from the repository's root
# (`docker build -f apps/site/Dockerfile .`), so the image and the release come from one commit.
#
# Everything the server uses is bundled into build/, so the image holds no node_modules.

# The build runs on the builder's own platform: what it makes is JavaScript, the same for every platform, so an arm64
# image's build is not emulated, which is slow and can stall.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/site/package.json apps/site/
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @mondarth/docs-site...
COPY tsconfig.base.json ./
COPY apps/site apps/site
# SvelteKit validates the environment when it analyses the build as well as when the server starts. These placeholders
# satisfy the build; the server reads, and validates, the real values when it starts.
RUN cd apps/site && pnpm exec svelte-kit sync && pnpm i18n:compile \
    && DATABASE_URL=postgres://build:build@localhost:5432/build SITE_URL=http://build.invalid STORAGE_DIR=/srv/docs \
    pnpm build

# The runtime's package.json, written here so that the image's own stage runs nothing, and needs no emulation.
RUN echo '{ "type": "module" }' > /repo/runtime-package.json

FROM node:24-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    MIGRATIONS_DIR=/app/drizzle \
    STORAGE_DIR=/srv/docs \
    BODY_SIZE_LIMIT=Infinity
WORKDIR /app
# The bundles are ES modules.
COPY --from=build /repo/runtime-package.json ./package.json
COPY --from=build /repo/apps/site/build ./build
COPY --from=build /repo/apps/site/drizzle ./drizzle
# The image's own unprivileged user, who writes the documentation to its storage, and nothing else.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "build/index.js"]
