# Referencia: contrato HTTP

Parte de la base del harness (AGENTS.md §8, §9 y §10).

## Respuesta exitosa

`meta` aparece **solo** cuando el endpoint pagina o filtra.

```jsonc
// Sin paginación ni filtros
{ "data": [ /* filas */ ] }

// Con paginación y/o filtros
{
  "data": [ /* filas */ ],
  "meta": {
    "pagination": { "page": 1, "pageSize": 50, "total": 1234, "totalPages": 25 },
    "filters": { "desde": "2026-01-01", "regional": "ANT" }
  }
}
```

## Respuesta de error

Siempre con el status HTTP correcto. `details` es opcional.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "El parámetro 'desde' debe ser una fecha ISO",
    "details": [{ "field": "desde", "issue": "isDateString" }],
    "requestId": "b1f2c3...",
    "path": "/api/v1/cartera/resumen",
    "timestamp": "2026-09-25T14:00:00.000Z"
  }
}
```

| Status | `code` | Origen típico |
|---|---|---|
| 400 | `VALIDATION_ERROR` | DTO inválido |
| 403 | `FORBIDDEN` | — |
| 404 | `NOT_FOUND` | ruta o recurso |
| 503 | `DATABASE_UNAVAILABLE` | pg: conexión rechazada, `08*`, `57P01` |
| 504 | `QUERY_TIMEOUT` | pg: `57014` (statement_timeout) |
| 500 | `INTERNAL_ERROR` | cualquier otro; sin stack ni SQL |

**Autenticación (SDK `@bi/iam-sdk`):** las rutas `/api/v1/auth/*` y el guard de los controllers responden con el formato del SDK, `{ error: { code, message } }`, sin `requestId`, `path` ni `timestamp` (excepción aceptada, ADR 0019). Códigos principales: `401` sin sesión o `INVALID_CREDENTIALS`, `403 FORBIDDEN` / `PROJECT_ACCESS_DENIED`, `423 ACCOUNT_LOCKED` y `429 TOO_MANY_ATTEMPTS` (con `Retry-After`), y `503 AUTH_UNAVAILABLE` si el IAM no responde. La tabla completa está en la documentación del SDK; la implementación, en `harness/playbooks/add-auth-sdk.md`.

## Cabeceras de seguridad

`securityHeaders()` (`templates/security/security-headers.ts` → `src/common/security/`) se registra en `src/main.ts` con `app.use(...)` antes de las rutas, sin helmet. En toda respuesta:

| Cabecera | Valor |
|---|---|
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'; base-uri 'none'` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |
| `Strict-Transport-Security` | `max-age=31536000` |
| `Cache-Control` | `no-store` (las respuestas llevan datos privados; la caché es la de Redis) |

Además quita `X-Powered-By`.

**IP real detrás de un proxy:** `HTTP_TRUST_PROXY` lista los proxies de confianza por red (`loopback`, `linklocal`, `uniquelocal`) o por IP/subred (`10.0.0.0/8`). Si está definida, `main.ts` llama a `app.set('trust proxy', <valor>)` y `req.ip` sale de `X-Forwarded-For` solo cuando la conexión viene de esos proxies. Vacía (default), se usa la IP del socket. Balanceador en red privada: `loopback, uniquelocal`. **Nunca `true` ni un número de saltos**: si la app también es accesible sin pasar por el balanceador, cualquiera falsificaría su IP con la cabecera (y el IAM limita los intentos de login por IP).

## CORS

**Los orígenes vienen del IAM** (ADR 0028). Los registra el proyecto del IAM y `@bi/iam-sdk` 1.2.0 o superior los sirve en memoria (`OriginsProvider`, token `IAM_ORIGINS`), con refresco en segundo plano. No hay `CORS_ORIGINS` ni lista local. Implementación de referencia: `harness/skills/nest-base/templates/cors/cors.ts` → `src/config/cors.ts`.

```ts
// app.module.ts, en IamModule.forRootAsync (add-auth-sdk.md)
origins: { source: 'iam', fallback: [], onError: (error) => logger.warn(`IAM origins: ${(error as { code?: string }).code}`) },
routes: { allowedOrigins: 'iam', onError },

// main.ts
app.enableCors(buildCorsOptions(app.get<OriginsProvider>(IAM_ORIGINS).corsOrigin, cors.maxAgeSeconds));
```

| Opción de `app.enableCors()` | Con `@bi/iam-sdk` 1.2.0+ | Sin la 1.2.0 (abierto) |
|---|---|---|
| `origin` | `corsOrigin` del SDK: solo los orígenes exactos registrados en el IAM (sin `Origin` → sin cabeceras CORS) | `'*'` |
| `credentials` | `true`: la sesión va en cookies `HttpOnly`. Es seguro solo porque el SDK compara contra la lista exacta del IAM | `false`: con `'*'` el navegador no envía ni acepta cookies de sesión |
| `methods` | `GET, POST, OPTIONS` | igual |
| `allowedHeaders` | `Authorization, Content-Type, X-Request-Id` | igual |
| `exposedHeaders` | `X-Cache, X-Request-Id` | igual |
| `maxAge` | `CORS_MAX_AGE_SECONDS` (`ENV_DEFAULTS`, 600) | igual |
| `optionsSuccessStatus` | `204` | igual |

- **`fallback: []`:** si el IAM no ha respondido al arrancar (el SDK espera hasta 3 s), o el proyecto no tiene orígenes registrados (`IAM_ORIGINS_EMPTY` en `onError`), **ningún origen pasa** hasta que el IAM conteste. Si el IAM cae después, el SDK conserva la última lista buena.
- **Mismos orígenes en la autenticación:** `routes.allowedOrigins: 'iam'` hace que las rutas `/api/v1/auth` verifiquen el `Origin` contra la misma lista. No se mantiene una segunda lista.
- **Orígenes locales:** el SDK acepta `http://localhost`. Regístralos solo en el proyecto del IAM de desarrollo: si el proyecto que usa producción los tiene, producción los permitiría con credenciales.
- **Sin `@bi/iam-sdk` 1.2.0 o superior:**
  - `main.ts` usa `buildCorsOptions(null, …)` y registra `OPEN_CORS_WARNING` al arrancar;
  - el front en otro origen no puede usar la sesión;
  - el agente **le pregunta al usuario qué hacer** (instalar la 1.2.0 o superior con su aprobación, o dejarlo abierto y registrarlo en `docs/PENDIENTES.md`), sin cerrarlo ni instalar por su cuenta (AGENTS.md §0).
- **Prohibido:** `origin: true`, reflejar el `Origin` recibido, `'*'` con `credentials: true`, o dejarlo abierto con el SDK 1.2.0 o superior instalado.
- **Tests:** `src/config/cors.spec.ts` y `test/cors.e2e-spec.ts`.
  - Con los orígenes del IAM, un preflight permitido responde `204` con `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials: true`, métodos, cabeceras y `max-age`; un origen no registrado no recibe `Access-Control-Allow-Origin` ni `Access-Control-Allow-Credentials`.
  - Sin la 1.2.0, la respuesta lleva `Access-Control-Allow-Origin: *` y no lleva `Access-Control-Allow-Credentials`.
- **`init.sh`** advierte:
  - `security.cors`: `src/main.ts` no llama a `enableCors`;
  - `security.cors-open`: refleja el origen o usa `'*'` con credenciales;
  - `security.cors-sdk`: CORS abierto porque el SDK falta o es anterior a la 1.2.0 (pregúntale al usuario);
  - `security.cors-iam`: el SDK es 1.2.0 o superior, pero no se usan sus orígenes;
  - `security.cors-legacy`: quedan `CORS_ORIGINS` o `CORS_LOCAL_ORIGINS`.

## Caché

- Header `X-Cache: HIT | MISS | BYPASS` en toda respuesta cacheable.
- Clave: `<prefix>:<cliente>:<modulo>:<endpoint>:v<version>:<hash-estable-de-filtros>`. El hash se calcula con sha256 sobre el JSON de los filtros con las claves ordenadas.

## Logging

- JSON estructurado (`nestjs-pino`). `requestId` desde `X-Request-Id` (si es seguro: `[A-Za-z0-9._-]`, máximo 128) o UUID generado, devuelto en la respuesta.
- Por request: método, ruta, status, duración, resultado de caché y conexión de BD.
- Redact: `authorization`, cookies (`cookie` y `set-cookie`) y `password`.
- Plantilla: `harness/skills/nest-base/templates/logging/logger-options.ts` (`buildLoggerParams`, `parseLogFormat`, `REDACT_PATHS`).

### Formato por entorno (`LOG_FORMAT`)

| Entorno | `LOG_FORMAT` | Ejemplo |
|---|---|---|
| Producción, QA, CI (y por defecto) | `json` | `{"level":30,"requestId":"a1b2c3","req":{"method":"GET","url":"/api/v1/cartera/resumen"},"res":{"statusCode":200},"responseTime":42,"msg":"GET /api/v1/cartera/resumen 200 42ms"}` |
| Desarrollo local | `pretty` | `10:21:03 INFO: [a1b2c3] GET /api/v1/cartera/resumen 200 42ms {"cache":"HIT"}` |

- Ambos formatos llevan los mismos campos y la **misma redacción**: el formato legible nunca muestra secretos.
- `pretty` usa `pino-pretty`, que es **devDependency**: la imagen de producción no lo incluye. Si se pide `pretty` y no está instalado, el logger vuelve a JSON.
- La validación rechaza `LOG_FORMAT=pretty` con `NODE_ENV=production`, y cualquier valor distinto de `json` o `pretty`.
- Los logs no incluyen el SQL ejecutado ni sus parámetros en ningún formato.

## Health

`GET /health` es público y usa terminus. Indicadores:
- `db_<nombre en minúsculas>`, uno por conexión;
- `cache`, con estado `up`, `down` o `disabled`.

| Situación | Respuesta |
|---|---|
| Todas las BDs arriba | `200` |
| Alguna BD caída | `503` |
| Redis caído o deshabilitado | sigue en `200`; `cache: down / disabled` |

`init.sh` consume este formato para informar qué base está caída.
