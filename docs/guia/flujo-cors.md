# Flujo de CORS con el IAM

Cómo funciona el CORS de punta a punta en un backend con `@bi/iam-sdk` 1.2.0 o superior. La decisión está en [ADR 0028](/adr/0028-cors-con-origenes-del-iam); las reglas, en [contrato HTTP](/tecnicas/contrato-http) y [autenticación con el SDK](/recetas/add-auth-sdk).

::: tip En una frase
Los orígenes del front se registran en el **proyecto del IAM**. El SDK los trae, los guarda en memoria y los refresca; el backend los aplica al CORS y a la verificación de `Origin` de sus rutas. No hay `CORS_ORIGINS` ni lista local.
:::

## 1. Configuración

**En el IAM**, quien administra el proyecto registra la URL principal del front y sus orígenes adicionales:
- forma `esquema://host[:puerto]`, con `https://` (`http://` solo en `localhost`), sin comodines ni rutas;
- `localhost` solo en el proyecto del IAM de desarrollo: si se registra en el de producción, producción lo aceptaría con credenciales.

**En el backend:**

| Pieza | Valor |
|---|---|
| `.env` | `IAM_URL`, `IAM_CLIENT_ID` e `IAM_CLIENT_SECRET`: la misma credencial de la autenticación |
| `ENV_DEFAULTS` | `CORS_MAX_AGE_SECONDS=600` |
| `IamModule` | `origins: { source: 'iam', fallback: [], onError }` y `routes: { allowedOrigins: 'iam', requireOrigin: false, onError }` |
| `main.ts` | `app.enableCors(buildCorsOptions(app.get(IAM_ORIGINS).corsOrigin, cors.maxAgeSeconds))` |

El CORS no agrega variables de entorno propias.

## 2. Arranque

```text
NestFactory.create
  └─ IamModule: OriginsProvider.ready()   (máx. 3 s, nunca falla)
       └─ GET {IAM_URL}/app/origins  con la credencial del cliente
            ├─ responde       → lista en memoria (source = 'iam')
            ├─ lista vacía    → [] y onError(IAM_ORIGINS_EMPTY)
            └─ no responde    → fallback [] y onError(código)
main.ts
  ├─ app.use(securityHeaders())
  ├─ app.enableCors(buildCorsOptions(origins.corsOrigin, 600))
  ├─ app.set('trust proxy', …)        solo si HTTP_TRUST_PROXY está definida
  └─ app.use('/api/v1/auth', IAM_AUTH_ROUTES)
app.listen()
```

Con `fallback: []`, si el IAM no responde al arrancar la app arranca igual, pero **ningún origen pasa** hasta que el IAM conteste (falla cerrado). `/health` sigue respondiendo: no depende del CORS.

## 3. En segundo plano

- El SDK vuelve a pedir la lista cada `refresh_after_seconds` del IAM (60 s por defecto), con `If-None-Match` y un desfase aleatorio de ±10 % por réplica. Un `304` no trae cuerpo.
- Si falla, **conserva la última lista buena** y espacia los reintentos (hasta 15 minutos), respetando `Retry-After`. `onError` recibe el código, nunca la credencial.
- Agregar o quitar un dominio en el IAM se aplica en todas las réplicas en un minuto, aproximadamente, sin desplegar el backend.

## 4. Una petición del navegador

Por ejemplo, el front en `https://app.cliente.com` llama a `GET /api/v1/<modulo>/<segmento>`.

**Preflight (`OPTIONS`).** El origen se compara contra la lista **en memoria**: nunca se llama al IAM por petición.
- Permitido: `204` con `Access-Control-Allow-Origin: https://app.cliente.com`, `Access-Control-Allow-Credentials: true`, métodos `GET, POST, OPTIONS`, cabeceras `Authorization, Content-Type, X-Request-Id` y `Max-Age: 600`.
- No permitido: sin cabeceras CORS. El navegador bloquea la petición.

**Petición real.** El navegador envía las cookies `HttpOnly` de la sesión (`credentials: 'include'` en el front):
1. CORS valida el origen y expone `X-Cache` y `X-Request-Id`.
2. `IamGuard` (`@IamAuth()`) valida la sesión y la renueva si el access token venció. Sin sesión, `401`; sin el permiso, `403`.
3. El controller responde `{ data, meta? }` con `X-Cache`.

## 5. Rutas de autenticación (`/api/v1/auth/*`)

Además del CORS, el SDK verifica el `Origin` contra la misma lista (`allowedOrigins: 'iam'`):

| `Origin` de la petición | Resultado |
|---|---|
| Registrado en el IAM | Sigue |
| Otro | `403 ORIGIN_NOT_ALLOWED` |
| Sin `Origin` | Pasa, porque `requireOrigin` es `false` (Postman, curl) |

El SDK también exige `Content-Type: application/json` en los `POST` y usa cookies `SameSite=Lax`: son sus defensas contra CSRF.

### `requireOrigin`

No es una variable de entorno: es una opción de `routes` en `IamModule`. Con `true`, `POST`, `PUT`, `PATCH` y `DELETE` sin `Origin` reciben `403 ORIGIN_REQUIRED` en las rutas del SDK, `auth.protect` e `IamGuard`. Necesita `allowedOrigins`: sin él la app no arranca.

El harness la deja en `false`. Activarla rompe a quien llama sin `Origin` (Postman, curl, un BFF que no lo reenvía), así que requiere una decisión en `harness/decisiones/`, sus e2e y la cabecera `Origin` en las requests `POST` de la colección de Postman.

## 6. Sin la 1.2.0

Si el SDK no está instalado o es anterior:
- `buildCorsOptions(null, …)` deja `Access-Control-Allow-Origin: *` **sin credenciales** y la app registra un warning al arrancar;
- el navegador no envía cookies, así que un front en otro origen **no puede usar la sesión**;
- `init.sh` lo reporta como `security.cors-sdk`, y el agente le pregunta al usuario qué hacer: instalar la 1.2.0 con su aprobación o dejarlo anotado en `docs/PENDIENTES.md`.

## 7. Lo que revisa `init.sh`

| Id | Cuándo aparece |
|---|---|
| `security.cors` | `main.ts` no llama a `enableCors` |
| `security.cors-open` | `origin: true`, o `credentials: true` con `'*'` |
| `security.cors-sdk` | CORS abierto porque falta la 1.2.0 |
| `security.cors-iam` | Hay 1.2.0, pero `main.ts` no usa `IAM_ORIGINS` o falta `source: 'iam'` |
| `security.cors-legacy` | Quedan `CORS_ORIGINS`, `CORS_LOCAL_ORIGINS` o `resolveCorsOrigins` |

Los mensajes exactos están en [Chequeos de init.sh](/referencia/chequeos#security). Los casos que `init.sh` todavía no detecta están en la [Hoja de ruta](/hoja-de-ruta).

## Quién decide qué

| Quién | Qué |
|---|---|
| Administrador del proyecto del IAM | Qué orígenes pasan, por entorno |
| SDK | Carga, refresco, lista en memoria y verificación de `Origin` en sus rutas |
| Harness (`cors.ts`) | Métodos, cabeceras, `credentials` y `maxAge`. Nunca `origin: true` ni `*` con credenciales |
| `init.sh` | Los chequeos `security.cors*` |
