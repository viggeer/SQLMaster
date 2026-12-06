export default [
  {
    ignores: ['node_modules/', 'coverage/', 'backend/logs/', 'frontend/dist/']
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        afterAll: 'readonly',
        beforeAll: 'readonly',
        console: 'readonly',
        describe: 'readonly',
        expect: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        test: 'readonly',
        URL: 'readonly'
      }
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error'
    }
  }
];
