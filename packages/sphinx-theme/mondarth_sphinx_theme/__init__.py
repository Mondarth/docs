"""Mondarth's Sphinx theme: documentation in the Mondarth design language, each page in the Mondarth shell."""

from pathlib import Path

from .configure import ManifestError, configure, read_manifest

__all__ = ['ManifestError', 'configure', 'read_manifest', 'setup']

# Sphinx writes a toctree's caption as a heading without its level, which the heading role requires (WCAG 4.1.2).
CAPTION = '<p class="caption" role="heading">'
LEVELLED = '<p class="caption" role="heading" aria-level="2">'


def caption_levels(html):
    """Gives each toctree caption in the HTML its heading level: under the page's title, the second."""
    return html.replace(CAPTION, LEVELLED)


def page_context(app, pagename, templatename, context, doctree):
    """Gives the captions their level, in the page's body and in the contents the templates write."""
    if isinstance(context.get('body'), str):
        context['body'] = caption_levels(context['body'])
    toctree = context.get('toctree')
    if callable(toctree):
        context['toctree'] = lambda **options: caption_levels(toctree(**options))


def setup(app):
    """Registers the theme as `mondarth` (`html_theme = 'mondarth'`)."""
    app.add_html_theme('mondarth', str(Path(__file__).parent))
    app.connect('html-page-context', page_context)
    return {'parallel_read_safe': True, 'parallel_write_safe': True}
