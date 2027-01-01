import baseConfig from './base.mjs';

/** @type {import('eslint').Linter.Config[]} */
export const nextjsConfig = [
  ...baseConfig,
  {
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
];

export default nextjsConfig;
