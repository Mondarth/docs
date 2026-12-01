"""Sphinx configuration for the documentation of Mondarth's documentation tooling."""

import os

project = 'Mondarth docs'
copyright = '2026, Ulenar of Mondarth'
author = 'Ulenar of Mondarth'
# The version the documentation describes: a release build sets it; a development build is `dev`.
release = os.environ.get('DOCS_VERSION', 'dev')

extensions = ['myst_parser', 'sphinx.ext.todo', 'sphinxcontrib.mermaid']
templates_path = ['_templates']
exclude_patterns = ['_build', 'Thumbs.db', '.DS_Store']

myst_enable_extensions = ['colon_fence', 'deflist', 'substitution']
myst_heading_anchors = 3

# Furo until the Mondarth theme (packages/sphinx-theme) is ready to take its place.
html_theme = 'furo'
html_title = project
html_static_path = ['_static']

todo_include_todos = True
todo_emit_warnings = False
