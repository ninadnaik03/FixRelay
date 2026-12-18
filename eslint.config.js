import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'client/dist/**', 'playwright-report/**'] },
  js.configs.recommended,
  { languageOptions: { globals: { ...globals.node, ...globals.browser } } }
];
