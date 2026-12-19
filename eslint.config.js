import js from '@eslint/js'
import tseslint from 'typescript-eslint'
export default tseslint.config(
  js.configs.recommended,
  { files: ["tests/*.mjs"], languageOptions: { globals: { Buffer: "readonly", Response: "readonly", AbortController: "readonly" } } },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      'no-irregular-whitespace': [
        'error',
        { skipStrings: true, skipJSXText: true },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
    },
  },
)
