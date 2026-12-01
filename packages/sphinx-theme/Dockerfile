# The toolchain image, ghcr.io/mondarth/sphinx: Sphinx, MyST and what documentation uses, pinned, and the Mondarth
# theme, so that a documentation project needs no Python of its own. Built from the repository's root:
#
#   docker build -f packages/sphinx-theme/Dockerfile -t mondarth-sphinx .

# The theme's generated parts, rendered from @mondarth/ui: JavaScript and CSS, the same for every platform, so built on
# the builder's own, never emulated.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/sphinx-theme/package.json packages/sphinx-theme/
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @mondarth/sphinx-theme...
COPY tsconfig.base.json ./
COPY packages/sphinx-theme packages/sphinx-theme
RUN pnpm --filter @mondarth/sphinx-theme build

FROM python:3.15-slim@sha256:94d3426f1def7db4a106a232ac121bfd975393e5dfd40a619b955fae45fe7913

RUN apt-get update \
    && apt-get install --yes --no-install-recommends make \
    && rm -rf /var/lib/apt/lists/*

COPY packages/sphinx-theme/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --root-user-action=ignore -r /tmp/requirements.txt

# The theme, its generated parts with it.
COPY --from=build /repo/packages/sphinx-theme/pyproject.toml /theme/pyproject.toml
COPY --from=build /repo/packages/sphinx-theme/mondarth_sphinx_theme /theme/mondarth_sphinx_theme
RUN pip install --no-cache-dir --root-user-action=ignore /theme && rm -rf /theme

# The build's commands: `mondarth-docs html` and `mondarth-docs livehtml`, in the set's folder.
COPY packages/sphinx-theme/toolchain/Makefile /usr/local/share/mondarth-docs/Makefile
COPY --chmod=755 packages/sphinx-theme/toolchain/mondarth-docs /usr/local/bin/mondarth-docs

# The container runs as the calling user, who has no home directory.
ENV HOME=/tmp \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /docs

CMD ["mondarth-docs", "html"]
