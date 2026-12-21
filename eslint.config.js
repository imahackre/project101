import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'ios', 'coverage'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      'no-console': 'error',
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Outbound network calls are blocked by SEC-02 / NFR-07.' },
        { name: 'XMLHttpRequest', message: 'Outbound network calls are blocked by SEC-02 / NFR-07.' },
        { name: 'WebSocket', message: 'Outbound network calls are blocked by SEC-02 / NFR-07.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'navigator', property: 'sendBeacon', message: 'Outbound beacons are blocked by SEC-02 / NFR-07.' },
        { object: 'window', property: 'fetch', message: 'Outbound network calls are blocked by SEC-02 / NFR-07.' },
        { object: 'globalThis', property: 'fetch', message: 'Outbound network calls are blocked by SEC-02 / NFR-07.' },
      ],
    },
  },
);
