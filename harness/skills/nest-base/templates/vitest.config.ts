// Plantilla del harness → vitest.config.ts (AGENTS.md §4 y §11).
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json (Vite 8).
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    // harness/ ships template specs that must never run as part of the project.
    exclude: [...configDefaults.exclude, 'harness/**'],
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/main.ts'],
    },
  },
});
