# docs.mondarth.com's image: the SvelteKit server (`node build/index.js`, the default), the migrations
# (`node build/migrate.js`), the keys command (`node build/keys.js`), and the re-render job (`node build/rerender.js`),
# with the renderer they render mystmd's site output with (/app/renderer, RENDERER_DIR). Built from the repository's root
# (`docker build -f apps/site/Dockerfile .`), so the image and the release come from one commit.
#
# Everything the server uses is bundled into build/, so the image holds no node_modules.

# The build runs on the builder's own platform: what it makes is JavaScript, the same for every platform, so an arm64
# image's build is not emulated, which is slow and can stall.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm, the version package.json's packageManager names, installed with npm (Node.js no longer ships corepack).
RUN npm install --global "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")"
COPY apps/site/package.json apps/site/
COPY packages/myst-render/package.json packages/myst-render/
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @mondarth/docs-site... --filter @mondarth/myst-render...
COPY tsconfig.base.json ./
# The renderer, which the site loads from its built files as it runs, rather than bundling it, so that a rendition
# records exactly the renderer that made it.
COPY packages/myst-render packages/myst-render
RUN pnpm --filter @mondarth/myst-render build
COPY apps/site apps/site
# SvelteKit validates the environment when it analyses the build as well as when the server starts. These placeholders
# satisfy the build; the server reads, and validates, the real values when it starts.
RUN cd apps/site && pnpm exec svelte-kit sync && pnpm i18n:compile \
    && DATABASE_URL=postgres://build:build@localhost:5432/build SITE_URL=http://build.invalid STORAGE_DIR=/srv/docs \
    pnpm build

# The runtime's package.json, written here so that the image's own stage runs nothing, and needs no emulation.
RUN echo '{ "type": "module" }' > /repo/runtime-package.json

FROM node:26-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    MIGRATIONS_DIR=/app/drizzle \
    STORAGE_DIR=/srv/docs \
    RENDERER_DIR=/app/renderer \
    BODY_SIZE_LIMIT=Infinity
WORKDIR /app
# The bundles are ES modules.
COPY --from=build /repo/runtime-package.json ./package.json
COPY --from=build /repo/apps/site/build ./build
COPY --from=build /repo/apps/site/drizzle ./drizzle
COPY --from=build /repo/packages/myst-render/dist/index.js ./renderer/index.js
COPY --from=build /repo/packages/myst-render/dist/assets ./renderer/assets
# The image's own unprivileged user, who writes the documentation to its storage, and nothing else.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "build/index.js"]
