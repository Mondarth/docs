"""A documentation set's Sphinx configuration, from its manifest: what every set built with the theme shares."""

import json
import os
import re
from datetime import date
from pathlib import Path

__all__ = ['MANIFEST', 'ManifestError', 'configure', 'read_manifest']

#: The manifest's name, in the set's folder, beside its conf.py.
MANIFEST = 'mondarth-docs.json'

AUDIENCES = ('public', 'internal')
# A product's or a set's name: a segment of the set's address, /<product>/<set>/<version>/.
SLUG = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')

EXTENSIONS = ['myst_parser', 'sphinx.ext.todo', 'sphinxcontrib.mermaid']
EXCLUDED = ['_build', 'Thumbs.db', '.DS_Store']
MYST_EXTENSIONS = ['colon_fence', 'deflist', 'substitution']
# Where a public set's reader signs in: Mondarth's accounts, which every Mondarth site shares.
SIGN_IN = 'https://accounts.mondarth.com/'
LEGAL_LINKS = [
    ('Terms', 'https://accounts.mondarth.com/terms'),
    ('Privacy', 'https://accounts.mondarth.com/privacy'),
]


class ManifestError(ValueError):
    """A set's manifest is missing, or says something the theme cannot use."""


def read_manifest(folder):
    """Reads and checks the manifest in the set's folder, raising ManifestError, which names it, when it is unusable."""
    path = Path(folder) / MANIFEST
    try:
        manifest = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError:
        raise ManifestError(f'{path}: no manifest; `pnpm create @mondarth/docs` writes one') from None
    except json.JSONDecodeError as error:
        raise ManifestError(f'{path}: not JSON ({error})') from None
    if not isinstance(manifest, dict):
        raise ManifestError(f'{path}: not a JSON object')

    problems = []
    for key in ('product', 'set'):
        value = manifest.get(key)
        if not isinstance(value, str) or not SLUG.match(value):
            problems.append(f'"{key}" must be lower-case letters and digits, words joined by hyphens')
    if not isinstance(manifest.get('title'), str) or not manifest['title'].strip():
        problems.append('"title" must be the set\'s title')
    if manifest.get('audience') not in AUDIENCES:
        problems.append('"audience" must be "public" or "internal"')
    for key in ('author', 'source'):
        if key in manifest and not isinstance(manifest[key], str):
            problems.append(f'"{key}" must be text')
    if problems:
        raise ManifestError(f'{path}: ' + '; '.join(problems))
    return manifest


def _add(namespace, key, values):
    """Adds the values to a list setting, after any the set's conf.py set before calling configure, without repeats."""
    current = list(namespace.get(key, []))
    namespace[key] = current + [value for value in values if value not in current]


def configure(namespace):
    """
    Configures a documentation set from its manifest: call it from the set's conf.py, with its globals.

        from mondarth_sphinx_theme import configure
        configure(globals())

    It sets the set's title and author; its version, from DOCS_VERSION, which a release build sets (`dev` otherwise);
    MyST, Mermaid and the to-do extension; and the Mondarth theme, its footer linking the set's source, when the
    manifest names it, and Mondarth's terms and privacy notice; and, for a public set, the way to sign in, in the header.
    The folders `_templates` and `_static` are used when they exist. To-dos show in internal sets alone. Anything conf.py sets after the call overrides what it set.
    """
    folder = Path(namespace.get('__file__', 'conf.py')).resolve().parent
    manifest = read_manifest(folder)
    title = manifest['title']
    author = manifest.get('author', 'Mondarth')

    namespace['project'] = title
    namespace['author'] = author
    namespace['copyright'] = f'{date.today().year}, {author}'
    namespace['release'] = namespace['version'] = os.environ.get('DOCS_VERSION') or 'dev'

    _add(namespace, 'extensions', EXTENSIONS)
    _add(namespace, 'exclude_patterns', EXCLUDED)
    _add(namespace, 'myst_enable_extensions', MYST_EXTENSIONS)
    namespace.setdefault('myst_heading_anchors', 3)
    # Sphinx warns of a folder it is given that does not exist, and a warning fails the build.
    if (folder / '_templates').is_dir():
        _add(namespace, 'templates_path', ['_templates'])
    if (folder / '_static').is_dir():
        _add(namespace, 'html_static_path', ['_static'])

    namespace['html_theme'] = 'mondarth'
    namespace['html_title'] = title
    links = ([('Source', manifest['source'])] if 'source' in manifest else []) + LEGAL_LINKS
    # A public set's pages offer the way to sign in, as stored; an internal set's, published elsewhere, none.
    sign_in = SIGN_IN if manifest['audience'] == 'public' else ''
    namespace['html_theme_options'] = {
        'footer_links': links,
        'sign_in_url': sign_in,
        **namespace.get('html_theme_options', {}),
    }
    # What the templates may say of the set: its product, name and audience.
    namespace['html_context'] = {
        'mondarth_docs': {key: manifest[key] for key in ('product', 'set', 'audience')},
        **namespace.get('html_context', {}),
    }

    namespace['todo_include_todos'] = manifest['audience'] == 'internal'
    namespace['todo_emit_warnings'] = False
    return manifest
