/**
 * Paraglide's configuration for docs.mondarth.com: its messages compile into src/lib/paraglide. What the site writes
 * (its front pages, and what it puts in a set's pages: the reader's menu, the notes on the version) is in the locale
 * the reader picked (the cookie every Mondarth site shares), or else the one their browser prefers, or else English.
 * The upload API and the health check are no page, and are left alone.
 */
import { defineConfig } from '@inlang/paraglide-js';

export default defineConfig({
  outdir: './src/lib/paraglide',
  strategy: ['cookie', 'preferredLanguage', 'baseLocale'],
  routeStrategies: [
    { match: '/api/:path(.*)?', exclude: true },
    { match: '/healthz', exclude: true },
  ],
  emitTsDeclarations: true,
});
