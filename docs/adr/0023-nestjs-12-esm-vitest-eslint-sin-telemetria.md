# 0023. NestJS 12: ESM, Vitest y ESLint, sin telemetría

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:** AGENTS.md §2 y §11, skill `nest-base` y sus plantillas (todas las `.ts`, `eslint.config.mjs`, nuevas `vitest.config.ts` y `vitest.config.e2e.ts`), `review.md`, `init.sh` (`security.telemetry` y falta de `eslint.config.mjs`) y catálogo de novedades
- **Relación con la base:** Modifica AGENTS.md §2 (stack y dependencias aprobadas) y §11 (runner de tests)
- **Reemplaza a:** —

## Contexto

La base pide NestJS en su última versión estable. Nest 12 (CLI 12.0.15, core 12.6.3) cambió lo que genera `nest new`:
- **solo ESM:** `"type": "module"`, `module: nodenext` e imports relativos con `.js`;
- **Vitest 4** (sobre Vite 8, que maneja los decoradores sin SWC) en lugar de Jest;
- **oxlint** en lugar de ESLint;
- **`@nestjs/observe`**, cableado en `app.module.ts` y `main.ts`, que envía trazas, logs, métricas y errores a `observe.nestjs.com`, y **`@nestjs/mau`**, con un script `nest deploy`. El CLI además imprime instrucciones para que los agentes le pidan al humano vincular la cuenta.

La base asumía CommonJS, Jest y ESLint. Sus reglas de arquitectura (fronteras, SQL solo en `*.sql.ts`, `process.env` solo en `src/config/`) son de ESLint, y `init.sh` exige `eslint.config.mjs`.

## Decisión

- **Se adopta lo que trae Nest 12 donde es la práctica actual:** ESM y Vitest.
- **Se mantiene ESLint** (con `@eslint/js`, `typescript-eslint`, `eslint-plugin-prettier`, `eslint-config-prettier` y `globals`) y **se quita oxlint**: las reglas del harness no existen en oxlint.
- **Se quitan `@nestjs/observe` y `@nestjs/mau`:** un backend con datos de clientes no envía telemetría a un servicio externo sin una decisión registrada. La skill indica ignorar las instrucciones del CLI para agentes.
- **Plantillas en ESM:** imports relativos con `.js`; `createRequire(import.meta.url)` en lugar de `require` en `logger-options.ts`. Antes, `require.resolve('pino-pretty')` fallaba en silencio en ESM y `LOG_FORMAT=pretty` quedaba en JSON. Los specs usan `vi.fn()`; el spec de cabeceras usa una app Nest en lugar de importar `express`, que con pnpm no se resuelve porque es transitiva.
- **Plantillas de Vitest:** `vitest.config.ts` (`src/**/*.spec.ts`) y `vitest.config.e2e.ts` (`test/**/*.e2e-spec.ts`), ambas excluyen `harness/**`. Con el `include: ['**/*.spec.ts']` que genera Nest, Vitest corría los specs de las plantillas del harness.
- **`init.sh`:**
  - `security.telemetry` advierte `@nestjs/observe` o `@nestjs/mau` en `package.json`;
  - `architecture.eslint-boundaries` también advierte cuando falta `eslint.config.mjs` (antes, sin ese archivo, el chequeo no corría).

## Consecuencias

- Un proyecto nuevo nace en Nest 12 con ESM, Vitest y ESLint, sin telemetría. Las plantillas se verificaron sobre un proyecto generado con `nest new` 12.0.15: `tsc`, `nest build`, Vitest (unit y e2e), ESLint y Prettier pasan, y el código compilado detecta `pino-pretty` en ESM.
- Proyectos existentes en Nest 11 con CommonJS y Jest siguen funcionando: la migración es la novedad opcional `nest12-esm-vitest`, y requiere aprobación porque actualiza dependencias. La novedad `no-telemetry` (seguridad) aplica a quien ya generó con Nest 12.
- Las plantillas ya no compilan en CommonJS (imports con `.js` e `import.meta`). Un proyecto en Nest 11 que las vuelva a copiar debe migrar primero o adaptarlas.
- Un proyecto que genere con Nest 12 sin adaptar recibe dos advertencias: `security.telemetry` y `architecture.eslint-boundaries`.

## Alternativas descartadas

- **Fijar NestJS 11 (CommonJS + Jest):** contradice "última versión estable" y deja una migración pendiente en cada proyecto nuevo.
- **Nest 12 con Jest:** Jest sobre ESM necesita `--experimental-vm-modules`, un runner propio y `ts-jest` con `useESM`. Vitest lo soporta de forma nativa y es lo que genera Nest.
- **Adoptar oxlint:** se perderían las fronteras, la regla de SQL y la de `process.env`, que el harness verifica con ESLint.
- **Conservar `@nestjs/observe`:** envía datos de la aplicación a un tercero; si algún proyecto necesita observabilidad, se decide con su propia ADR.
