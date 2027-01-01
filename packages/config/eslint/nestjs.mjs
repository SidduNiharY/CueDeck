import baseConfig from './base.mjs';

/** @type {import('eslint').Linter.Config[]} */
export const nestjsConfig = [
  ...baseConfig,
  {
    rules: {
      'no-console': 'off',
    },
  },
];

export default nestjsConfig;
