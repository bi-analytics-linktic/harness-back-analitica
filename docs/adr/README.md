# ADR del harness

Decisiones de diseño **del paquete `@bi-analytics/arness-back`**. No se instalan en los repos que lo usan: cada uno registra las suyas en su propio `harness/decisiones/`.

| # | Decisión | Estado | Fecha |
|---|---|---|---|
| [0001](0001-registro-de-decisiones.md) | Registrar las decisiones fuera de la base del harness | Aceptada | 2026-09-25 |
| [0002](0002-harness-en-carpeta-propia.md) | El harness vive en su propia carpeta `harness/` | Aceptada | 2026-09-25 |
| [0003](0003-distribucion-como-paquete.md) | Distribuir el harness como paquete npm con CLI | Aceptada (canal de publicación modificado por 0004 y 0013) | 2026-09-25 |
| [0004](0004-instalacion-desde-git.md) | Instalar el paquete desde git, sin registro npm | Reemplazada por 0013 | 2026-09-25 |
| [0005](0005-compatibilidad-con-proyectos-instalados.md) | Compatibilidad con proyectos instalados: init.sh por advertencias y actualización reversible | Aceptada | 2026-10-20 |
| [0006](0006-cors-con-allowlist-por-entorno.md) | CORS con allowlist por entorno | Reemplazada por 0028 | 2026-10-20 |
| [0007](0007-fronteras-de-arquitectura-verificadas.md) | Fronteras de arquitectura verificadas por ESLint e init.sh | Aceptada | 2026-10-20 |
| [0008](0008-monitor-ssr-con-react.md) | Tablero monitor con React SSR protegido por ACCESS_TOKEN | Obsoleta (retirado por 0018) | 2026-10-20 |
| [0009](0009-configuracion-centralizada.md) | Configuración centralizada: process.env solo en src/config/configuration.ts | Aceptada (defaults y validación modificados por 0021) | 2026-10-23 |
| [0010](0010-logs-json-y-formato-legible.md) | Logs: JSON en producción y formato legible en desarrollo | Aceptada | 2026-10-23 |
| [0011](0011-documentacion-del-proyecto-en-docs.md) | Documentación del proyecto en docs/: técnico, evolutivo y pendientes | Aceptada | 2026-10-23 |
| [0012](0012-doctor-con-catalogo-de-novedades.md) | doctor con catálogo de novedades por versión | Aceptada | 2026-10-23 |
| [0013](0013-publicacion-en-npm.md) | Publicar el paquete en el registro público de npm | Aceptada (scope modificado por 0014) | 2026-10-23 |
| [0014](0014-scope-npm-bi-analytics.md) | Publicar bajo el scope `@bi-analytics` | Aceptada | 2026-10-26 |
| [0015](0015-node-lts-con-aprobacion.md) | Detectar la última LTS de Node y actualizar solo con aprobación humana | Aceptada | 2026-10-26 |
| [0016](0016-evolutivo-con-hora-y-responsable.md) | Entradas del evolutivo con hora de Bogotá y responsable | Aceptada | 2026-10-26 |
| [0017](0017-endurecimiento-de-autenticacion.md) | Endurecimiento de la autenticación: intentos, sesión y cabeceras | Aceptada (intentos y sesión retirados por 0018) | 2026-10-26 |
| [0018](0018-retiro-de-autenticacion-y-monitor.md) | Retirar de la base la autenticación, el límite de intentos y el monitor | Aceptada | 2026-11-11 |
| [0019](0019-cors-con-credenciales-y-proxy-por-red.md) | CORS con credenciales, proxy de confianza por red y rutas de auth en /api/v1/auth | Aceptada (CORS reemplazado por 0028) | 2026-11-11 |
| [0020](0020-autenticacion-con-iam-sdk.md) | Autenticación con el SDK del IAM de Linktic (`@bi/iam-sdk`) | Aceptada | 2026-11-11 |
| [0021](0021-variables-de-entorno-con-defaults-centralizados.md) | Variables de entorno con defaults centralizados en `env.defaults.ts` | Aceptada (`CORS_ORIGINS` modificado por 0022) | 2026-12-01 |
| [0022](0022-cors-origins-combinado-con-origen-local.md) | `CORS_ORIGINS` combinado con el origen local fuera de producción | Reemplazada por 0028 | 2026-12-02 |
| [0023](0023-nestjs-12-esm-vitest-eslint-sin-telemetria.md) | NestJS 12: ESM, Vitest y ESLint, sin telemetría | Aceptada | 2026-12-02 |
| [0024](0024-estandar-de-postman.md) | Estándar de la colección de Postman | Aceptada | 2026-12-02 |
| [0025](0025-reglas-de-comentarios.md) | Reglas de comentarios en el código (*Clean Code*), obligatorias | Aceptada | 2026-12-02 |
| [0026](0026-clases-de-variables-en-env.md) | `.env` solo con secretos, valores por entorno y toggles | Aceptada (`CORS_ORIGINS` retirada por 0028) | 2026-12-02 |
| [0027](0027-agente-de-seguridad.md) | Agente de seguridad que lanza el usuario | Aceptada | 2026-12-02 |
| [0028](0028-cors-con-origenes-del-iam.md) | CORS con los orígenes del IAM (`@bi/iam-sdk` 1.2.0+) | Aceptada | 2026-12-03 |
| [0029](0029-sitio-de-documentacion-con-vitepress.md) | Sitio de documentación del harness con VitePress | Aceptada | 2026-12-03 |
