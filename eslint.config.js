import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/**
 * Layering rules: core <- store <- views/ui.
 * `core` is pure TypeScript (no React, three.js or app state) so it stays testable.
 */
const noUp = (patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // three.js / react-three-fiber mutate scene objects imperatively inside useFrame/effects by design.
    files: ['src/views/view3d/**', 'src/views/closet/ClosetPreview3D.tsx'],
    rules: { 'react-hooks/immutability': 'off' },
  },
  {
    files: ['src/core/**'],
    rules: noUp([
      { group: ['react', 'react-dom', 'three', '@react-three/*'], message: 'core must stay framework-free' },
      { group: ['@/store/*', '@/views/*', '@/ui/*'], message: 'core cannot import upper layers' },
    ]),
  },
  {
    files: ['src/store/**'],
    rules: noUp([{ group: ['@/views/*', '@/ui/*'], message: 'store cannot import views' }]),
  },
);
