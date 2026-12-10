import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import router from '@tanstack/eslint-plugin-router';
import query from '@tanstack/eslint-plugin-query';
import unusedImports from 'eslint-plugin-unused-imports';
import stylistic from '@stylistic/eslint-plugin';
import globals from 'globals';

const reactPackages = [
  'packages/app/**/*.{ts,tsx}',
  'packages/design/**/*.{ts,tsx}',
  'packages/diplomatic/**/*.{ts,tsx}',
  'packages/document/**/*.{ts,tsx}',
  'packages/facsimile/**/*.{ts,tsx}',
  'packages/plain/**/*.{ts,tsx}',
  'packages/manifest/**/*.{ts,tsx}',
  'packages/search/**/*.{ts,tsx}',
  'packages/searchfield/**/*.{ts,tsx}',
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/routeTree.gen.ts',
      '**/*.config.{js,ts,mjs,cjs}',
      '**/public/mockServiceWorker.js',
      'eslint.config.js',
      '**/server.js',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,

  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      '@stylistic': stylistic,
      'unused-imports': unusedImports,
    },
    rules: {
      "@typescript-eslint/consistent-type-definitions": ['warn', 'type'],
      '@typescript-eslint/no-unsafe-member-access': 'warn',
      '@typescript-eslint/only-throw-error': ['error', {
        allow: [{ from: 'package', package: '@tanstack/router-core', name: 'NotFoundError' }],
      }],
      '@stylistic/quotes': ['error', 'single', { avoidEscape: true }],
      '@stylistic/semi': ['error', 'always'],
      'curly': ['error', 'all'],
      '@stylistic/comma-dangle': ['error', 'always-multiline'],
      '@stylistic/indent': ['error', 2, { SwitchCase: 1 }],
      '@stylistic/arrow-parens': ['error', 'always'],
      '@stylistic/object-curly-spacing': ['error', 'always'],
      'unused-imports/no-unused-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', {
        varsIgnorePattern: '^_',
        argsIgnorePattern: '^_',
      }],
      '@typescript-eslint/restrict-template-expressions': ['error', {
        allowNumber: true,
        allowBoolean: true,
      }],
      '@typescript-eslint/no-confusing-void-expression': ['error', {
        ignoreArrowShorthand: true
      }],
      'arrow-body-style': ['error', 'as-needed'],

      // TODO: enable
      '@typescript-eslint/no-unsafe-assignment': 'off', // Unsafe assignment of an `any` value
      '@typescript-eslint/no-unnecessary-condition': 'off', // Unnecessary optional chain on a non-nullish value
      '@typescript-eslint/no-unsafe-argument': 'off', //Unsafe argument of type `any` assigned to a parameter of type `Error`
      '@typescript-eslint/no-dynamic-delete': 'off', // Do not delete dynamically computed property keys
      '@typescript-eslint/no-non-null-assertion': 'off', // Allow non-null assertion when we know for sure there is a value
    },
  },

  {
    files: reactPackages,
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  {
    // Allow *Variants functions, helpers and hooks next to components (editing these files reloads the page instead of hot-swapping)
    files: [
      'packages/design/src/components/ui/Button.tsx',
      'packages/design/src/components/ui/CardBase.tsx',
      'packages/design/src/components/ui/CardGlance.tsx',
      'packages/design/src/components/ui/Container.tsx',
      'packages/design/src/components/ui/Divider.tsx',
      'packages/design/src/components/ui/EntityIcon.tsx',
      'packages/design/src/components/ui/EntityTag.tsx',
      'packages/design/src/components/ui/ObjectCard.tsx',
      'packages/design/src/components/ui/SearchBar.tsx',
      'packages/design/src/components/ui/Section.tsx',
      'packages/design/src/components/ui/Typography.tsx',
      'packages/search/src/queryExpansion/TermSelectionProvider.tsx',
    ],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },

  {
    files: [
      'packages/app/**/*.{ts,tsx}',
    ],
    plugins: {
      '@tanstack/router': router,
      '@tanstack/query': query,
    },
    rules: {
      ...router.configs.recommended.rules,
    },
  },

  {
    files: ['**/*.spec.{ts,tsx}'],
    rules: {},
  },
  {
    ...tseslint.configs.disableTypeChecked,
    files: ['packages/e2e/scripts/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);