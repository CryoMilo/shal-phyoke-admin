import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'print-bridge-code-for-ref.js', '.claude']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='type'][value.value=/^(date|time|month|week|datetime-local)$/]",
          message: "Use DateField, TimeField or DatePicker from components/ui, never the browser's own picker.",
        },
      ],
    },
  },
  // Every Supabase call lives in src/api (Phase 4 data layer); screens use src/queries.
  {
    files: ['src/**/*.{js,jsx}'],
    ignores: ['src/api/**', 'src/services/supabase.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/services/supabase', './supabase', '@supabase/supabase-js'],
              message: 'Only src/api may talk to Supabase. Add a function there and call it through src/queries.',
            },
          ],
        },
      ],
    },
  },
])
