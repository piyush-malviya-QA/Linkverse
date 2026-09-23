// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // test/ is Node CLI tooling (the accuracy/perf harness), same category
    // as scripts/* - console output is its actual job, not app code.
    ignores: ['dist/*', 'components/*', 'scripts/*', 'test/*'],
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='fetch']",
          message: 'Use browserFetch() from utils/browserFetch.ts instead of raw fetch() to ensure SSRF checks run.',
        },
      ],
    },
  },
  {
    files: ['utils/fetchUtils.ts', 'utils/browserFetch.ts'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
]);
