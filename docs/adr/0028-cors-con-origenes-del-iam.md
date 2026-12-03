# 0028. CORS con los orígenes del IAM (`@bi/iam-sdk` 1.2.0+)

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:**
  - plantillas `templates/cors/` (`cors.ts` y su spec), `templates/e2e/cors.e2e-spec.ts`, `templates/config/` (`configuration.ts`, `env.defaults.ts` y su spec) y `templates/env.example`;
  - AGENTS.md §0, §8, §9, §13.9 y §14;
  - `contrato-http.md`, `configuracion.md`, playbooks `add-auth-sdk.md` y `review.md`, skill `nest-base` y agente `seguridad`;
  - `init.sh` (`security.cors*`, `env.*`) y catálogo de novedades.
- **Relación con la base:**
  - Reemplaza a ADR 0006 y ADR 0022.
  - Reemplaza la parte de CORS de ADR 0019; el proxy de confianza y las rutas en `/api/v1/auth` siguen vigentes.
  - Quita `CORS_ORIGINS` de las clases de ADR 0026 y de `REQUIRED_IN_PRODUCTION`.
- **Reemplaza a:** 0006, 0022

## Contexto

Hasta ahora, la allowlist de CORS vivía en `CORS_ORIGINS`, definida en cada entorno, y fuera de producción se combinaba con `CORS_LOCAL_ORIGINS` (ADR 0006 y 0022).

`@bi/iam-sdk` 1.2.0 (2026-12-02) trae los orígenes del front registrados en el proyecto del IAM:
- `OriginsProvider` y el token `IAM_ORIGINS` los sirven en memoria y los refrescan en segundo plano;
- se aplican al CORS y a la verificación de `Origin` de las rutas del SDK.

El equipo decidió dar prioridad al CORS del IAM, quitar el del harness y, en los proyectos sin esa versión, dejar el CORS abierto y preguntarle al usuario qué hacer.

## Decisión

- **Con `@bi/iam-sdk` 1.2.0 o superior, los orígenes vienen solo del IAM:**
  - `IamModule` lleva `origins: { source: 'iam', fallback: [] }` y `routes.allowedOrigins: 'iam'`;
  - `main.ts` usa `app.enableCors(buildCorsOptions(app.get(IAM_ORIGINS).corsOrigin, maxAgeSeconds))`, con `credentials: true`, métodos `GET`, `POST` y `OPTIONS`, y las mismas cabeceras.
- **El `fallback` es `[]`:** no hay lista local. Si el IAM no ha respondido al arrancar, o el proyecto no tiene orígenes registrados, ningún origen pasa (falla cerrado) hasta que el IAM conteste. El SDK reintenta con backoff y avisa por `onError` (`IAM_ORIGINS_EMPTY`).
- **Sin la 1.2.0** (SDK no instalado o anterior):
  - el CORS queda abierto con `'*'` y **sin credenciales** (`buildCorsOptions(null, …)`), y la app registra un warning al arrancar;
  - el agente **no lo cierra ni instala el SDK por su cuenta**: le pregunta al usuario qué hacer (instalar la 1.2.0 o superior con su aprobación, o dejarlo abierto y registrarlo en `docs/PENDIENTES.md`).

  `init.sh` lo reporta como `security.cors-sdk`.
- **Se retiran `CORS_ORIGINS` y `CORS_LOCAL_ORIGINS`**, junto con `parseCorsOrigins`, `resolveCorsOrigins` y `corsOriginsSource`. `CORS_MAX_AGE_SECONDS` sigue en `ENV_DEFAULTS`.
- **Nunca se refleja el `Origin` de la petición (`origin: true`) ni se usa `'*'` con credenciales.**

## Consecuencias

- **`init.sh`:** agrega `security.cors-sdk` (CORS abierto sin la 1.2.0), `security.cors-iam` (SDK 1.2.0+ sin usar sus orígenes) y `security.cors-legacy` (restos de `CORS_ORIGINS` o `CORS_LOCAL_ORIGINS`).
  - `security.cors` y `security.cors-open` cambian de criterio.
  - Se retira `security.cors-env`.
  - La versión del SDK sale de `node_modules/@bi/iam-sdk` o, si no está instalado, de la URL en `package.json`.
- **Novedad `iam-cors`** (seguridad): reemplaza a `cors-allowlist`. Un `declined` de `cors-allowlist` ya no aplica.
- **Orígenes del front:** quien administra el proyecto del IAM decide qué orígenes pasan, y cambiar un dominio ya no requiere desplegar el backend.
  - El SDK acepta `http://localhost`. Si un proyecto del IAM que usa producción lo registra, producción lo permitiría con credenciales, algo que antes el harness impedía (ADR 0022). Los orígenes locales se registran solo en el proyecto del IAM de desarrollo.
- **Sin la 1.2.0**, el front en otro origen no puede usar la sesión: con `'*'` el navegador no envía ni acepta cookies. La autenticación desde otro origen solo funciona después de instalar la 1.2.0.
- **Despliegues existentes:** se retira `CORS_ORIGINS` de cada entorno y se registran los orígenes del front en el proyecto del IAM antes de actualizar.

## Alternativas descartadas

- **`CORS_ORIGINS` como `fallback`, opcional u obligatoria en producción:** el equipo prefiere una sola fuente, el IAM, aunque el SDK recomienda un piso local.
- **Reflejar el `Origin` con credenciales mientras no haya 1.2.0:** cualquier sitio podría usar la sesión del usuario. "Abierto" es `'*'` sin credenciales.
- **Filtrar en el backend los orígenes que entrega el IAM (por ejemplo, `localhost` en producción):** vuelve a dividir la regla entre el harness y el IAM, y el equipo quiere al IAM como la única fuente.
