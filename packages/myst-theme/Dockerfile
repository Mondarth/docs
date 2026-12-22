# syntax=docker/dockerfile:1
# The toolchain image, ghcr.io/mondarth/myst: mystmd, Mondarth's site template, renderer and plugins, pinned, so that a
# documentation set builds and previews with nothing of its own installed. Built from the repository's root:
#
#   docker build -f packages/myst-theme/Dockerfile -t mondarth-myst .
#
# mystmd is built from Mondarth's fork (Mondarth/mystmd), for its preprocessors (offered upstream in
# jupyter-book/mystmd#852), at the commit MYSTMD_COMMIT names; once mystmd releases them, it is mystmd's own release.

# mystmd's command line: one JavaScript file, the same for every platform, so built on the builder's own.
FROM --platform=$BUILDPLATFORM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS mystmd
ARG MYSTMD_COMMIT=ff9a9e1a4ecd0efa4c885567e30b4d5c001ee7e5
ADD https://github.com/Mondarth/mystmd.git#${MYSTMD_COMMIT} /mystmd
WORKDIR /mystmd
RUN bun install --frozen-lockfile \
    && bun run build --filter=mystmd... \
    && test -s packages/mystmd/dist/myst.cjs

# The renderer, the plugins and the template: JavaScript and CSS, built on the builder's own platform too.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
# pnpm, the version package.json's packageManager names, installed with npm (Node.js no longer ships corepack).
RUN npm install --global "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")"
COPY packages/myst-render/package.json packages/myst-render/
COPY packages/myst-plugins/package.json packages/myst-plugins/
COPY packages/myst-theme/package.json packages/myst-theme/
RUN pnpm install --frozen-lockfile --ignore-scripts \
    --filter @mondarth/myst-render... --filter @mondarth/myst-plugins... --filter @mondarth/myst-theme...
COPY packages/myst-render packages/myst-render
COPY packages/myst-plugins packages/myst-plugins
COPY packages/myst-theme packages/myst-theme
RUN pnpm --filter @mondarth/myst-render --filter @mondarth/myst-plugins build

FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e

# mystmd.
COPY --from=mystmd /mystmd/packages/mystmd/dist/myst.cjs /opt/mondarth/mystmd/myst.cjs
# Mondarth's plugins: one file, which a set's myst.yml names (project.plugins).
COPY --from=build /repo/packages/myst-plugins/dist/mondarth.mjs /opt/mondarth/plugins/mondarth.mjs
# The site template, which a set's myst.yml names (site.template), and the renderer it runs: its built library and
# theme, as the template imports them. The template's commands are TypeScript, which Node runs as it is.
COPY --from=build /repo/packages/myst-theme/template.yml /repo/packages/myst-theme/package.json /opt/mondarth/theme/
COPY --from=build /repo/packages/myst-theme/src /opt/mondarth/theme/src
COPY --from=build /repo/packages/myst-render/package.json /opt/mondarth/theme/node_modules/@mondarth/myst-render/
COPY --from=build /repo/packages/myst-render/dist /opt/mondarth/theme/node_modules/@mondarth/myst-render/dist
# The build's commands: `mondarth-docs html`, `mondarth-docs site` and `mondarth-docs livehtml`, in the set's folder;
# and mystmd's own, as `myst`.
COPY packages/myst-theme/toolchain/mondarth-docs.ts /opt/mondarth/toolchain/mondarth-docs.ts
RUN printf '#!/bin/sh\nexec node /opt/mondarth/toolchain/mondarth-docs.ts "$@"\n' > /usr/local/bin/mondarth-docs \
    && printf '#!/bin/sh\nexec node /opt/mondarth/mystmd/myst.cjs "$@"\n' > /usr/local/bin/myst \
    && chmod 755 /usr/local/bin/mondarth-docs /usr/local/bin/myst

# The container runs as the calling user, who has no home directory.
ENV HOME=/tmp

WORKDIR /docs

EXPOSE 8000 8001

CMD ["mondarth-docs", "html"]
