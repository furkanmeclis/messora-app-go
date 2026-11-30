// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
    expoConfig,
    {
        ignores: [
            'node_modules/*',
            '.expo/*',
            'coverage/*',
            'ios/*',
            'android/*',
            'src/api/schema.gen.ts',
        ],
    },
    {
        rules: {
            'no-console': ['error', { allow: ['warn', 'error'] }],
        },
    },
    {
        files: ['scripts/**', 'ci_scripts/**', '*.config.js'],
        rules: { 'no-console': 'off' },
    },
]);
