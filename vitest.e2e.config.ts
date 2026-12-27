import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['apps/*/tests/**/*.e2e.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
  },
});
