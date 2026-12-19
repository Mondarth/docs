import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsdoc from 'eslint-plugin-jsdoc';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

export default defineConfig(
  // Generated output; not ours to lint.
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/.svelte-kit/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'docs/_build/**',
      // The renderer's fixture, as mystmd builds it and the renderer renders it; and its end-to-end results.
      'packages/myst-render/tests/fixture/_build/**',
      'packages/myst-render/tests/probe/_build/**',
      'packages/myst-plugins/tests/project/_build/**',
      'tests/e2e/render-results/**',
      'tests/e2e/render-report/**',
      // Paraglide's, compiled from the site's messages.
      'apps/*/src/lib/paraglide/**',
      // The Sphinx theme's generated parts, built from its sources (packages/sphinx-theme/generate).
      'packages/sphinx-theme/mondarth_sphinx_theme/static/**',
    ],
  },
  { languageOptions: { globals: { ...globals.node } } },
  js.configs.recommended,
  ts.configs.strictTypeChecked,
  ts.configs.stylisticTypeChecked,
  prettier,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'separate-type-imports' }],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-console': 'error',
    },
  },
  // The packages' public surface is documented in TSDoc.
  {
    files: ['{apps,packages}/*/src/**/*.ts'],
    plugins: { jsdoc },
    rules: {
      'jsdoc/require-jsdoc': [
        'error',
        { publicOnly: true, require: { FunctionDeclaration: true }, contexts: ['TSInterfaceDeclaration'] },
      ],
    },
  },
  // Configuration files that a tool requires in JavaScript are not type-checked.
  {
    files: ['**/*.js'],
    extends: [ts.configs.disableTypeChecked],
  },
);
