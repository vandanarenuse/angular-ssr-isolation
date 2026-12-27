import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'packages/*/tests/**/*.test.ts'],
    exclude: ['packages/core/poc/**', '**/node_modules/**', '**/dist/**'],
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/**/*.ts', 'packages/angular/src/**/*.ts'],
      exclude: ['packages/core/src/index.ts', 'packages/angular/src/index.ts', 'packages/*/src/types.ts'],
    },
  },
});
