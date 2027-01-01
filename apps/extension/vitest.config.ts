import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@cuedeck/types': path.resolve(__dirname, '../../packages/types/dist/index.js'),
      '@cuedeck/api-client': path.resolve(__dirname, '../../packages/api-client/dist/index.js'),
      '@cuedeck/sync': path.resolve(__dirname, '../../packages/sync/dist/index.js'),
      '@cuedeck/ui-tokens': path.resolve(__dirname, '../../packages/ui-tokens/dist/index.js'),
      '@': path.resolve(__dirname),
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['src/__tests__/**/*.test.ts'],
  },
});
