import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  // Never lint generated files.
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', 'auth-service/drizzle/**'] },

  js.configs.recommended,
  tseslint.configs.recommended,

  // Rules for all code.
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      eqeqeq: 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // Allows `declare global { namespace Express { ... } }` for typing req.auth.
      '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
    },
  },

  // React frontend.
  {
    files: ['web/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  // k6 load-test scripts use k6 globals.
  {
    files: ['scripts/k6/**/*.js'],
    languageOptions: { globals: { __ENV: 'readonly', __VU: 'readonly' } },
  },

  // Must be last: turns off rules that clash with Prettier.
  prettier,
]);
