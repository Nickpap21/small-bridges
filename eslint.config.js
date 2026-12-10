import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Besides the usual checks, this file holds three rules of the project that a
 * linter can enforce:
 *
 *  1. The domain is pure: no framework, no I/O, no clock, no randomness.
 *  2. Domain modules depend on each other in one direction only (ADR 0001).
 *  3. Interface text lives in the translation files, never in components.
 */

/** A module may import only from the modules before it in this list. */
const MODULES = ['curriculum', 'family', 'lesson-preparation', 'lesson-play', 'notebook'];

const OUTSIDE_WORLD = [
  { group: ['react', 'react-*', 'react/*'], message: 'The domain does not know about React.' },
  { group: ['hono', 'hono/*', '@hono/*'], message: 'The domain does not know about HTTP.' },
  { group: ['dexie', 'dexie/*', 'drizzle-orm', 'drizzle-orm/*', 'pg'], message: 'The domain does not know about storage.' },
  { group: ['xstate', 'xstate/*', '@xstate/*'], message: 'State machines live in the app; the domain holds the rules they use.' },
  { group: ['ai', '@ai-sdk/*'], message: 'AI providers are reached through a port, from the API.' },
  { group: ['node:*', 'fs', 'path', 'crypto', 'http', 'https'], message: 'The domain runs in the browser and on the server alike.' },
  { group: ['@small-bridges/*'], message: 'The domain depends on no other package of this repository.' },
];

const IMPURE_SYNTAX = [
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: 'Pass the time in as an argument.' },
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Pass the time in as an argument.' },
  { selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']", message: 'Pass randomness in as an argument.' },
];

const IMPURE_GLOBALS = ['fetch', 'setTimeout', 'setInterval', 'window', 'document', 'localStorage', 'indexedDB', 'navigator', 'process'].map(
  (name) => ({ name, message: 'The domain has no access to the outside world.' }),
);

const domainModules = MODULES.map((name, index) => {
  const later = MODULES.slice(index + 1);
  return {
    files: [`packages/domain/src/${name}/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...OUTSIDE_WORLD,
            ...(later.length > 0
              ? [
                  {
                    group: later.flatMap((module) => [`**/${module}`, `**/${module}/**`]),
                    message: `"${name}" may depend only on: ${MODULES.slice(0, index).join(', ') || 'nothing'}.`,
                  },
                ]
              : []),
          ],
        },
      ],
    },
  };
});

const GREEK = '[\\u0370-\\u03FF\\u1F00-\\u1FFF]';
const TEXT_IN_CODE = [
  { selector: `Literal[value=/${GREEK}/]`, message: 'Interface text belongs in src/i18n/locales/el.json.' },
  { selector: `TemplateElement[value.raw=/${GREEK}/]`, message: 'Interface text belongs in src/i18n/locales/el.json.' },
  { selector: `JSXText[value=/${GREEK}/]`, message: 'Interface text belongs in src/i18n/locales/el.json.' },
];

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'docs/**', '**/playwright-report/**', '**/test-results/**'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['error'] }],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
    },
  },

  // 1. A pure domain.
  {
    files: ['packages/domain/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: OUTSIDE_WORLD }],
      'no-restricted-syntax': ['error', ...IMPURE_SYNTAX],
      'no-restricted-globals': ['error', ...IMPURE_GLOBALS],
    },
  },
  // 2. One direction between modules.
  ...domainModules,

  // The app.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  // 3. No interface text in components.
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...TEXT_IN_CODE] },
  },

  // Things that run on Node.
  {
    files: ['apps/api/**/*.ts', 'apps/web/*.config.ts', 'apps/web/e2e/**/*.ts', 'apps/web/scripts/**/*.mjs', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/api/src/server.ts', 'apps/api/src/e2e-server.ts'],
    rules: { 'no-console': 'off' },
  },
);
