// Plantilla del harness → vitest.config.e2e.ts (AGENTS.md §11).
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    exclude: [...configDefaults.exclude, 'harness/**'],
  },
});
