export default [
  {
    ignores: ['node_modules/', 'coverage/', 'backend/logs/']
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        describe: 'readonly',
        expect: 'readonly',
        process: 'readonly',
        test: 'readonly'
      }
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error'
    }
  }
];
