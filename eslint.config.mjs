import coreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

/**
 * Flat config. `eslint-config-next` v16 ships flat config arrays directly, so
 * the legacy `FlatCompat` bridge is neither needed nor compatible with ESLint 10.
 */
const config = [
  {
    ignores: [
      '.next/**',
      'out/**',
      'node_modules/**',
      'next-env.d.ts',
      // Hand-written service worker: browser globals, no module system.
      'public/sw.js',
      'scripts/**',
    ],
  },
  ...coreWebVitals,
  ...nextTypescript,
  {
    settings: {
      /*
       * Pin the React version explicitly. Leaving it unset makes
       * eslint-plugin-react auto-detect, and its detection path still calls
       * `context.getFilename()`, which ESLint 10 removed.
       */
      react: { version: '19.2' },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
];

export default config;
