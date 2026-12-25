import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist', 'node_modules', 'src/sw.js', 'src-windows'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ['tools/**/*.mjs'], languageOptions: { globals: { process: 'readonly', console: 'readonly', Buffer: 'readonly', window: 'readonly', document: 'readonly', URL: 'readonly', OfflineAudioContext: 'readonly', OffscreenCanvas: 'readonly', Image: 'readonly', btoa: 'readonly', performance: 'readonly' } } },
);
