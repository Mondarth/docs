## [@mondarth/create-docs-v1.2.0](https://github.com/Mondarth/docs/compare/%40mondarth%2Fcreate-docs-v1.1.0...%40mondarth%2Fcreate-docs-v1.2.0) (2026-12-20)

### Features

* **create-docs:** name Node.js 26 in a repository's new .nvmrc ([7f2f451](https://github.com/Mondarth/docs/commit/7f2f451cdfad4837ba11509f2d05fac52e053dd8))

### Build System

* **deps:** require Node.js 26 for create-docs ([d1346b0](https://github.com/Mondarth/docs/commit/d1346b03c5597e063b40812217e368031f908d6d))

## [@mondarth/create-docs-v1.1.0](https://github.com/Mondarth/docs/compare/@mondarth/create-docs-v1.0.1...@mondarth/create-docs-v1.1.0) (2026-12-20)

### Features

* **create-docs:** run the Node.js the repository's .nvmrc names ([9d9f914](https://github.com/Mondarth/docs/commit/9d9f914f9a58eccd060c8171469354d262720414))

## [@mondarth/create-docs-v1.0.1](https://github.com/Mondarth/docs/compare/@mondarth/create-docs-v1.0.0...@mondarth/create-docs-v1.0.1) (2026-12-19)

### Bug Fixes

* **create-docs:** migrate an orphan as a hidden page of the contents ([7bede2e](https://github.com/Mondarth/docs/commit/7bede2e681ca65f1f0185860d391424fb696229f))
* **create-docs:** read past conf.py's docstring in migrate ([10e1c01](https://github.com/Mondarth/docs/commit/10e1c01fed8e3238dde642b75d0de63c24a9ad0e))

## [@mondarth/create-docs-v1.0.0](https://github.com/Mondarth/docs/compare/@mondarth/create-docs-v0.4.0...@mondarth/create-docs-v1.0.0) (2026-12-19)

### ⚠ BREAKING CHANGES

* **create-docs:** create-docs writes and brings up to date mystmd sets,
built with ghcr.io/mondarth/myst; it refuses to bring a Sphinx set up
to date until `create-docs migrate` has moved it.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UA1qqNRDRFhNJN4hrKAt9A

### Features

* **create-docs:** publish a public set's site output, for rendering ([fa90f60](https://github.com/Mondarth/docs/commit/fa90f60004c01119007dbd98ae2a8d90cc5c9a68))
* **create-docs:** take a set's substitutions in its manifest ([d82fa3e](https://github.com/Mondarth/docs/commit/d82fa3e3caab1aaa2dc57cc98e89c4374b32b847))
* **create-docs:** write mystmd sets, and migrate Sphinx ones ([8b8dd87](https://github.com/Mondarth/docs/commit/8b8dd8792d43c94f20c09401f311edc4a22f3fa9))

### Bug Fixes

* **create-docs:** say the release workflow calls the set's workflow ([485eb39](https://github.com/Mondarth/docs/commit/485eb397b7b04f86e69a9a8418992ad5a88227a9))

### Performance Improvements

* **create-docs:** migrate a set a page at a time, not all at once ([de29c76](https://github.com/Mondarth/docs/commit/de29c760fa962df078d7134e725ce71b3656cc09))
* **create-docs:** migrate with string methods, its I/O overlapped ([9259ec0](https://github.com/Mondarth/docs/commit/9259ec00eee7d9c5ea44a71efb0311278e555598))
* **create-docs:** rewrite each page as migrate reads it ([5e1f54b](https://github.com/Mondarth/docs/commit/5e1f54b9c2cd58a95bdc196c83a23ccec3f81f44))

## [@mondarth/create-docs-v0.4.0](https://github.com/Mondarth/docs/compare/@mondarth/create-docs-v0.3.0...@mondarth/create-docs-v0.4.0) (2026-12-02)

### Features

* **create-docs:** take a set's version from any JSON file with one ([70c64f6](https://github.com/Mondarth/docs/commit/70c64f65a808705a5d1a4e4d412b9188369c7a8a))

### Bug Fixes

* **create-docs:** ask an internal set for no tags it never uses ([10622cd](https://github.com/Mondarth/docs/commit/10622cd968db09fc5d8b82dfe06e6fd2221ae955))
* **create-docs:** quote the set's title in its workflow ([f9ac9ff](https://github.com/Mondarth/docs/commit/f9ac9ffff4c3c80eaa12723651a623b33994af6a))

## [@mondarth/create-docs-v0.3.0](https://github.com/Mondarth/docs/compare/@mondarth/create-docs-v0.2.0...@mondarth/create-docs-v0.3.0) (2026-12-02)

### Features

* **create-docs:** leave an internal set to its repository to publish ([580a62c](https://github.com/Mondarth/docs/commit/580a62c88002c0a0a79e65248cee6cdd7002d849))
* **create-docs:** run a repository's prepare script before each build ([e355154](https://github.com/Mondarth/docs/commit/e35515422c9e71a98c22a28a19daef44d4f95435))

## [@mondarth/create-docs-v0.2.0](https://github.com/Mondarth/docs/compare/@mondarth/create-docs-v0.1.0...@mondarth/create-docs-v0.2.0) (2026-12-02)

### Features

* **create-docs:** give each public set a key secret of its own ([e14ca18](https://github.com/Mondarth/docs/commit/e14ca1879d2e054d65b4d26183fc392bfdddc3cf))

## [@mondarth/create-docs-v0.1.0](https://github.com/Mondarth/docs/compare/@mondarth/create-docs-v0.0.0...@mondarth/create-docs-v0.1.0) (2026-12-01)

### Features

* **create-docs:** add a documentation set to a repository ([a6576dc](https://github.com/Mondarth/docs/commit/a6576dc8687e21f56e63fa5dfff7de9fa4f57e95))
