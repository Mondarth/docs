"""configure(): a set's Sphinx configuration from its manifest. Run in the toolchain image (`pnpm test:theme`)."""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from mondarth_sphinx_theme import ManifestError, configure

MANIFEST = {
    'product': 'emma',
    'set': 'extension',
    'title': 'EMMA browser extension',
    'audience': 'public',
    'version': {'from': 'packages/extension/package.json'},
}


class Configure(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(mock.patch.dict(os.environ, {}, clear=False))
        os.environ.pop('DOCS_VERSION', None)

    def write(self, manifest):
        (self.folder / 'mondarth-docs.json').write_text(
            manifest if isinstance(manifest, str) else json.dumps(manifest), encoding='utf-8'
        )

    def configured(self, manifest=MANIFEST, **settings):
        """The namespace a conf.py in the folder has after configure(globals()), given the settings it made first."""
        self.write(manifest)
        namespace = {'__file__': str(self.folder / 'conf.py'), **settings}
        configure(namespace)
        return namespace

    def test_sets_the_title_theme_and_extensions(self):
        conf = self.configured()
        self.assertEqual(conf['project'], 'EMMA browser extension')
        self.assertEqual(conf['html_title'], 'EMMA browser extension')
        self.assertEqual(conf['html_theme'], 'mondarth')
        self.assertEqual(conf['author'], 'Mondarth')
        for extension in ('myst_parser', 'sphinx.ext.todo', 'sphinxcontrib.mermaid'):
            self.assertIn(extension, conf['extensions'])
        self.assertEqual(conf['myst_heading_anchors'], 3)
        self.assertEqual(conf['html_context']['mondarth_docs'], {'product': 'emma', 'set': 'extension', 'audience': 'public'})

    def test_takes_the_version_from_the_release_build(self):
        self.assertEqual(self.configured()['release'], 'dev')
        os.environ['DOCS_VERSION'] = '0.16.0'
        conf = self.configured()
        self.assertEqual((conf['release'], conf['version']), ('0.16.0', '0.16.0'))

    def test_links_the_source_when_named_then_the_terms_and_privacy_notice(self):
        links = self.configured()['html_theme_options']['footer_links']
        self.assertEqual([label for label, _ in links], ['Terms', 'Privacy'])
        sourced = self.configured({**MANIFEST, 'source': 'https://github.com/Mondarth/EMMA', 'author': 'Someone'})
        self.assertEqual(sourced['html_theme_options']['footer_links'][0], ('Source', 'https://github.com/Mondarth/EMMA'))
        self.assertEqual(sourced['author'], 'Someone')

    def test_offers_the_way_to_sign_in_in_public_sets_alone(self):
        self.assertEqual(self.configured()['html_theme_options']['sign_in_url'], 'https://accounts.mondarth.com/')
        internal = self.configured({**MANIFEST, 'audience': 'internal'})
        self.assertEqual(internal['html_theme_options']['sign_in_url'], '')

    def test_shows_to_dos_in_internal_sets_alone(self):
        self.assertFalse(self.configured()['todo_include_todos'])
        self.assertTrue(self.configured({**MANIFEST, 'audience': 'internal'})['todo_include_todos'])

    def test_uses_the_templates_and_static_folders_only_when_they_exist(self):
        conf = self.configured()
        self.assertNotIn('templates_path', conf)
        self.assertNotIn('html_static_path', conf)
        (self.folder / '_templates').mkdir()
        (self.folder / '_static').mkdir()
        conf = self.configured()
        self.assertEqual((conf['templates_path'], conf['html_static_path']), (['_templates'], ['_static']))

    def test_keeps_what_the_set_configured_before_it(self):
        conf = self.configured(extensions=['sphinx.ext.autodoc', 'myst_parser'], html_theme_options={'footer_links': []})
        self.assertEqual(conf['extensions'][:2], ['sphinx.ext.autodoc', 'myst_parser'])
        self.assertEqual(conf['extensions'].count('myst_parser'), 1)
        # The set's options win, each by its own key; the theme's others stay.
        self.assertEqual(conf['html_theme_options']['footer_links'], [])
        self.assertIn('sign_in_url', conf['html_theme_options'])


class Manifest(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def refused(self, manifest):
        """The message of the error configure raises for the manifest given (None: no manifest)."""
        if manifest is not None:
            text = manifest if isinstance(manifest, str) else json.dumps(manifest)
            (self.folder / 'mondarth-docs.json').write_text(text, encoding='utf-8')
        with self.assertRaises(ManifestError) as raised:
            configure({'__file__': str(self.folder / 'conf.py')})
        return str(raised.exception)

    def test_names_a_missing_manifest_and_how_to_write_one(self):
        message = self.refused(None)
        self.assertIn('mondarth-docs.json', message)
        self.assertIn('pnpm create @mondarth/docs', message)

    def test_refuses_what_is_not_a_json_object(self):
        self.assertIn('not JSON', self.refused('{'))
        self.assertIn('not a JSON object', self.refused('[]'))

    def test_says_each_field_that_is_wrong(self):
        message = self.refused({**MANIFEST, 'product': 'EMMA', 'set': 'a b', 'title': ' ', 'audience': 'everyone'})
        for field in ('"product"', '"set"', '"title"', '"audience"'):
            self.assertIn(field, message)

    def test_refuses_an_author_or_source_that_is_not_text(self):
        self.assertIn('"source"', self.refused({**MANIFEST, 'source': 1}))


if __name__ == '__main__':
    unittest.main()
