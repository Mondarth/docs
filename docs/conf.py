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

html_theme = 'mondarth'
html_title = project
html_theme_options = {
    'footer_links': [
        ('Source', 'https://github.com/Mondarth/docs'),
        ('Terms', 'https://accounts.mondarth.com/terms'),
        ('Privacy', 'https://accounts.mondarth.com/privacy'),
    ],
}
html_static_path = ['_static']

todo_include_todos = True
todo_emit_warnings = False
