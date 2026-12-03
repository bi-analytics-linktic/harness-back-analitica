# AGENTS.md

Fuente única de instrucciones para cualquier agente IA (Claude Code, Codex, Gemini CLI, Cursor u otro). Vive en `harness/AGENTS.md`; el `AGENTS.md` de la raíz es un enlace simbólico a este archivo, y `CLAUDE.md`, `GEMINI.md` y `.cursor/rules/` solo apuntan aquí. **Todas las rutas son relativas a la raíz del proyecto.** Los detalles de consulta están en `harness/reference/` y se leen **solo cuando la tarea lo requiere**.

> **Base del harness: la instala y actualiza el paquete `@bi-analytics/arness-back` (desde npm; `pnpm arness sync`) y no se edita en este repo.** Toda decisión posterior va en `harness/decisiones/` (§17), que pertenece al repo. Lee `harness/decisiones/README.md` antes de trabajar.

## 0. Antes de empezar: `./harness/init.sh`

Ejecuta `./harness/init.sh` **antes de cualquier cambio**. Revisa el harness, la estructura y el toolchain, las reglas de SQL, lint, formato, build, tests y `/health` (cada base de datos y la caché).

Por defecto **los hallazgos son advertencias** (`⚠`, exit 0): el proyecto sigue funcionando tal cual. Muchos backends adoptaron el harness con el código ya en producción y no cumplen todas las reglas nuevas.

- **Advertencias (exit 0):** infórmalas al usuario en tu reporte y **continúa**. No las corrijas por tu cuenta si no son parte de la tarea, y **no introduzcas advertencias nuevas** con tu cambio.
- **Fallo (exit 1): no continúes.** Ocurre ante un fallo **crítico** (hoy solo `.env` o `.env.local` versionado en git), con `--strict` o con un chequeo marcado como `required` en `harness/arness.config.json`. Informa los fallos exactos y espera instrucciones. No entres en ciclos de reintentos.
- Si el usuario pide corregir algo: **máximo 3 intentos**; después vuelve a informar.
- Nunca modifiques `init.sh`, reglas de ESLint ni tests, ni silencies chequeos en `harness/arness.config.json`, para que pasen. Silenciar un chequeo es decisión humana y lleva motivo.
- Opciones: `--strict`, `--json` (salida para máquinas), `--quick` (sin lint, build, tests ni health), `--e2e`, `--no-health` e `--install`. `pnpm arness doctor` resume, sin modificar nada, las **novedades por adoptar** de cada versión (seguridad, recomendadas y opcionales, con sus pasos) y el resto de los hallazgos.
- **Nueva LTS de Node (`toolchain.node-lts`):** `init.sh` compara `.nvmrc` con la última LTS publicada (sin red, lo omite). Si hay una más nueva, **no actualices por tu cuenta**: analiza el impacto con `harness/playbooks/update-node-lts.md`, preséntale el análisis al humano y actualiza solo con su aprobación explícita. Si no aprueba, va a `docs/PENDIENTES.md`.
- **CORS abierto (`security.cors-sdk`):** sin `@bi/iam-sdk` 1.2.0 o superior, el CORS queda abierto a cualquier origen y sin credenciales (§9). **No lo cierres ni instales el SDK por tu cuenta:** pregúntale al usuario qué hacer (instalar la 1.2.0 o superior con su aprobación, siguiendo `harness/playbooks/add-auth-sdk.md`, o dejarlo así y registrarlo en `docs/PENDIENTES.md`).
- **Después de `pnpm arness sync`:** ejecuta `pnpm arness doctor` e **informa** al humano las novedades por adoptar. No las implementes si no son parte de la tarea; adoptar o declinar una novedad es decisión humana (declinar va con motivo en `harness/arness.config.json` → `declined`).
- Al terminar una tarea, `./harness/init.sh` debe terminar en 0 y sin advertencias nuevas respecto al inicio.

## 1. Qué es este proyecto

Plantilla base para los **backends de analítica** del equipo:
- **Reportes de solo lectura** sobre una o varias bases **PostgreSQL**.
- Organización **cliente → módulo → endpoint**, con arquitectura hexagonal por feature.
- **Redis como caché opcional**: la API funciona igual con Redis activo, desactivado o caído.

No es transaccional: no crea, modifica ni borra datos de negocio.

## 2. Stack

| Tema | Elección |
|---|---|
| Runtime | Node.js **última LTS** (`.nvmrc`) + TypeScript strict, **ESM** (`"type": "module"`, `module: nodenext`) |
| Framework | NestJS **última versión estable** (dist-tag `latest`) |
| Paquetes | **pnpm** (nunca npm ni yarn) |
| BD | PostgreSQL vía `pg`, SQL nativo, **sin ORM ni query builder** |
| Caché | Redis vía `ioredis`, Cache-Aside, degradable |
| Config / validación | `@nestjs/config`, `class-validator`, `class-transformer` |
| Logs / health | `nestjs-pino`, `@nestjs/terminus` |
| Calidad / tests | ESLint + Prettier (nunca oxlint); Vitest + Supertest |
| Entrega | Docker + Azure Pipelines |

**Dependencias aprobadas:** las de la tabla, `pino-http`, `@types/pg`, `@bi-analytics/arness-back` (dev), las de ESLint (`eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-prettier`, `eslint-config-prettier` y `globals`, dev) y las que genera `nest new`, **salvo** `oxlint`, `oxlint-tsgolint`, `@nestjs/observe` y `@nestjs/mau`, que se quitan: la telemetría hacia servicios externos no se instala sin una decisión registrada. Además `@bi/iam-sdk`, el SDK de autenticación del IAM de Linktic (§8), instalado desde la URL del IAM con la versión exacta; actualizarlo también requiere aprobación. Además `pino-pretty` **solo como devDependency**, para el formato legible de logs en desarrollo (§10). Cualquier otra requiere aprobación humana registrada en `harness/decisiones/`. La base del proyecto se crea con la skill `nest-base`.

## 3. Comandos

```bash
./harness/init.sh                  # revisión: SIEMPRE antes y después de trabajar (--strict en CI)
pnpm start:dev | pnpm build
pnpm lint | pnpm lint:check        # --fix | sin corregir, 0 warnings
pnpm format | pnpm format:check
pnpm test | pnpm test:e2e | pnpm test:cov
pnpm arness status | sync           # integridad y versión del harness | actualizar la base
pnpm arness doctor | rollback       # novedades por adoptar y hallazgos (solo lectura) | volver a la base anterior
pnpm arness decision new "<título>" # nueva decisión en harness/decisiones/
```

## 4. Estructura

```
src/
├── main.ts · app.module.ts
├── config/          # carga y validación de variables de entorno
├── common/          # transversal, sin negocio: database, cache, http, logging, health, security
└── modules/<cliente>/<modulo>/
    ├── README.md
    ├── <modulo>.module.ts
    └── <endpoint>/  # §5
```

Raíz (proyecto NestJS): `postman/` (`harness/reference/postman.md`), `FRONT.md`, `docs/` (`TECNICO.md`, `EVOLUTIVO.md` y `PENDIENTES.md`, §12), `test/` (e2e), `.env.example`, `Dockerfile`, `azure-pipelines.yml`, `.nvmrc`, ESLint y Prettier.

Harness (todo en `harness/`, separado del proyecto): `AGENTS.md`, `init.sh`, `agents/`, `skills/`, `playbooks/`, `reference/`, `decisiones/`, `arness.config.json` (opcional, del repo) y `progress.md` (estado de trabajo, no versionado). En la raíz solo quedan puentes: el enlace `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/`, y los enlaces `.claude/agents`, `.claude/skills` y `.agents/skills`. El código del proyecto nunca vive en `harness/`, y `harness/` nunca entra al build, a los tests ni a la imagen Docker.

- El primer nivel de `src/modules/` es **siempre el cliente** (ej. `src/modules/fiduprevisora/`).
- `common/` no importa de `modules/`. Los módulos no se importan entre sí (ni entre clientes); lo compartido va a `common/`. Un módulo solo sale de su carpeta hacia `src/common/` o `src/config/`.
- Lo verifican ESLint (`eslint.boundaries.mjs`, regla `@typescript-eslint/no-restricted-imports`) e `init.sh`.

## 5. Patrón por endpoint (hexagonal por feature)

Un reporte es `GET /api/v1/<modulo>/<segmento>` y vive en una carpeta con estos archivos:

| Archivo | Rol |
|---|---|
| `<e>.controller.ts` | HTTP: valida, delega y fija `X-Cache`. Sin lógica; nunca toca el repository |
| `<e>.service.ts` | Caso de uso: Cache-Aside y envelope `{ data, meta? }`. Depende de la **interfaz** del repository, nunca de `pg` |
| `<e>.repository.ts` | Token + interfaz (puerto) + implementación con `pg` (adaptador). Ejecuta el SQL y mapea filas |
| `<e>.sql.ts` | Funciones **puras** `(filters) => { text, values }`. **Único lugar con texto SQL** |
| `<e>.columns.ts` | Columnas expuestas, `Object.freeze`. Es el **contrato** con frontend |
| `<e>-query.dto.ts` | Query params tal como llegan por HTTP, con validación |
| `<e>-filters.dto.ts` | Filtros normalizados: lo que cruza las capas |
| `<e>.entity.ts` | Tipo de la fila devuelta |
| `*.spec.ts` | Un spec por archivo con lógica: controller, service, repository, sql y query DTO como mínimo |

**Regla de agrupación:** si una carpeta del módulo tiene **más de 2 archivos del mismo tipo**, se agrupan en una carpeta por tipo (`controllers/`, `services/`, `repositories/`, `sql/`, `columns/`, `dto/`, `entities/`). Con 1 o 2, estructura plana.

`init.sh` verifica la regla de agrupación y que cada `<e>.controller.ts` tenga en su módulo los archivos de la tabla y sus specs.

## 6. Base de datos

- **Solo lectura:** solo `SELECT` (incluye CTE y vistas). Prohibidos `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `TRUNCATE`, DDL y migraciones.
- **Pools:** cada pool abre sesión con `default_transaction_read_only = on` y un `statement_timeout`.
- **Parámetros:** todo valor externo va como parámetro (`$1`, `$2`…). **Nunca** se concatenan ni interpolan valores.
- **Allowlist:** lo no parametrizable (columna de orden, `ASC`/`DESC`) sale de una allowlist basada en `.columns.ts`.
- **Paginación:** `LIMIT`/`OFFSET` parametrizados y `pageSize` máximo.
- **Estilo:** palabras clave SQL en MAYÚSCULAS, que es lo que detectan ESLint e `init.sh`.
- **Conexiones:** una o varias, nombradas en `DATABASES` de `ENV_DEFAULTS` (`'MAIN,REPORTS'`) + `DB_<NOMBRE>_*`. Se inyectan con `getPoolToken('<NOMBRE>')` y cada repository declara la suya. Variables: `harness/reference/configuracion.md`.
- **Buenas prácticas** (columnas explícitas, N+1, agregación, tipos de `pg`, índices): `harness/reference/sql.md`.

## 7. Caché (Redis, degradable)

- **Cache-Aside** en el service: leer caché → si no hay dato o falla, consultar BD → escribir caché sin bloquear la respuesta.
- `CacheService` **nunca lanza hacia el negocio**: ante error, timeout o `CACHE_ENABLED=false`, registra un warning y actúa como MISS/BYPASS.
- Si Redis cae, la API sigue respondiendo desde PostgreSQL.
- **Clave versionada** (`...:v<n>:<hash-filtros>`): sube `v<n>` cuando cambian el SQL o las columnas.
- **Detalle** (clave, `X-Cache`): `harness/reference/contrato-http.md`.

## 8. Autenticación

- **Única forma: el SDK `@bi/iam-sdk`** del IAM de Linktic. Toda autenticación por access token (`ACCESS_TOKEN`, JWT propio, `Bearer`) está **deprecada**: no se implementa ni se mantiene, y no se crea ninguna otra.
- **Ninguna ruta sin autenticación:** todo controller de `src/modules/` lleva `@IamAuth()`. Solo quedan abiertas `GET /health` y las rutas del SDK en `/api/v1/auth/*`.
- **Permisos desde el SDK:** se autoriza con `@RequirePermission('<permiso>')`, no por rol, y los nombres de permiso los define el humano. Sin listas de roles en variables de entorno (`IAM_ALLOWED_ROLES` se elimina).
- **Sesión en cookies `HttpOnly`** que gestiona el SDK: los tokens nunca llegan al front. Por eso CORS lleva `credentials: true` con los orígenes del IAM (§9).
- **Credenciales** en `IAM_URL`, `IAM_CLIENT_ID` e `IAM_CLIENT_SECRET` (secreto, sin default).
- **Detalle e implementación:** `harness/playbooks/add-auth-sdk.md`. Antes de escribir código, lee la documentación incluida en el SDK (`node_modules/@bi/iam-sdk/AGENTS.md` y `docs/GUIDE.md`).

## 9. Contrato HTTP

- Prefijo `/api/v1`, recursos en kebab-case y query params en camelCase.
- `ValidationPipe` con `whitelist`, `forbidNonWhitelisted` y `transform`.
- **Éxito:** `{ data, meta? }`. `meta` (`pagination` y `filters`) solo cuando el endpoint pagina o filtra.
- **Error:** `{ error: { code, message, details?, requestId, path, timestamp } }` con el status HTTP correcto.
- Los errores de PostgreSQL nunca se exponen tal cual.
- **Cabeceras de seguridad:** `securityHeaders()` en toda respuesta (CSP, `nosniff`, `X-Frame-Options`, `no-store`, HSTS) y sin `X-Powered-By`, sin helmet.
- **CORS: los orígenes vienen del IAM** (`@bi/iam-sdk` 1.2.0 o superior): los registra el proyecto del IAM y el SDK los sirve en `IAM_ORIGINS` (`origins: { source: 'iam', fallback: [] }` y `routes.allowedOrigins: 'iam'`). `main.ts` usa `buildCorsOptions(app.get(IAM_ORIGINS).corsOrigin, …)`, con `credentials: true` (la sesión va en cookies `HttpOnly`) y métodos `GET`, `POST` y `OPTIONS`. Sin la 1.2.0, `buildCorsOptions(null, …)` lo deja abierto con `*` y **sin credenciales**, y se le pregunta al usuario qué hacer (§0). No hay `CORS_ORIGINS` ni lista local. Nunca `origin: true`, reflejar el origen de la petición ni `*` con credenciales.
- **Ejemplos, tabla de códigos y CORS:** `harness/reference/contrato-http.md`.

## 10. Logging y health

- **Logs:** JSON estructurado con `requestId` (`X-Request-Id`), con redacción de tokens, contraseñas y secretos. Nunca `console.log`. En desarrollo local, `LOG_FORMAT=pretty` muestra una línea legible por evento con los mismos campos y la misma redacción; por defecto y en producción siempre es `json` (la app no arranca con `pretty` y `NODE_ENV=production`).
- **Health:** `GET /health` es público y reporta cada BD y la caché. Si una BD está caída responde `503`; si Redis está caído o deshabilitado, sigue en `200`.

## 11. Tests (estándar NestJS)

- **Runner:** Vitest con `globals` (`vitest.config.ts` y `vitest.config.e2e.ts`, que excluyen `harness/`). Los mocks usan `vi.fn()` y `vi.spyOn()`.
- **Unit:** `*.spec.ts` junto a cada archivo, con `Test.createTestingModule`. El repository se mockea por su token; `.sql.ts` se prueba como función pura (`text` + `values`).
- **E2E:** `test/*.e2e-spec.ts` con Supertest: autenticación (sin sesión → `401`, sin permiso → `403`), envelope, errores y `X-Cache`.
- Todo cambio de comportamiento lleva su test. Nunca `.skip` ni `.only` para pasar el pipeline.

## 12. Documentación obligatoria

Crear o cambiar un endpoint actualiza, **en el mismo cambio**:
1. **`postman/<nombre-proyecto>.postman_collection.json`** (v2.1, `harness/reference/postman.md`): una request por endpoint en la carpeta `<cliente>` › `<modulo>`, con `{{baseUrl}}` y sus query params. La sesión la da `Auth › Login`. Sin secretos: `iamEmail` e `iamPassword` van vacías.
2. **`FRONT.md`**: guía breve para frontend con qué devuelve, parámetros, un ejemplo recortado y **cómo consumirlo de forma recomendada**. La plantilla está en el playbook `new-endpoint`.
3. **`README.md` del módulo**: propósito, endpoints, conexión y tablas o vistas.

Cambiar `.columns.ts`, los filtros o el envelope es un **cambio de contrato**: actualiza `FRONT.md` y sube la versión de la clave de caché.

**Documentación del proyecto (`docs/`)**, plantillas en `harness/skills/nest-base/templates/docs/`:
- **`docs/EVOLUTIVO.md`**: toda entrega (endpoint, módulo, conexión, cambio de contrato) agrega **en el mismo cambio** una entrada al final: fecha y hora de Bogotá (`TZ=America/Bogota date '+%Y-%m-%d %H:%M %z'`), cliente/módulo, **responsable** (`git config user.name` de quien trabaja en ese momento; si está vacío, pregúntalo y nunca pongas el nombre del agente), qué se entregó en lenguaje de negocio y referencia. **Solo avance:** nunca pendientes, bloqueos, stoppers ni riesgos. Las entradas anteriores no se reescriben.
- **`docs/PENDIENTES.md`**: lo que quedó abierto (pendientes, bloqueos, recomendaciones, deuda técnica, advertencias de `init.sh` sin corregir), con fecha, contexto y tipo. Al resolverse pasa a *Resueltos*.
- **`docs/TECNICO.md`**: arquitectura, módulos, conexiones (sin credenciales), variables propias, despliegue y enlace a las decisiones. Se actualiza cuando cambian.
- `FRONT.md` sigue en la raíz.

## 13. Reglas prohibidas

Un agente **nunca**:
1. Escribe SQL fuera de `*.sql.ts`, ni concatena o interpola valores en SQL.
2. Ejecuta o agrega escrituras, DDL o migraciones.
3. Lee, edita o muestra `.env` ni secretos reales, o pone en `.env.example` un secreto distinto del placeholder `change-me`. Las variables nuevas van a la validación de `src/config/` y, según su clase (§14), a `ENV_DEFAULTS` o a `.env.example` y `.env.local`.
4. Agrega, quita o actualiza dependencias sin aprobación humana.
5. Loguea o devuelve tokens, contraseñas, stack traces o errores crudos de PostgreSQL.
6. Hace que la API dependa de Redis.
7. Deja un endpoint de `src/modules/` sin `@IamAuth()`, implementa una autenticación distinta del SDK `@bi/iam-sdk`, o devuelve tokens al front.
8. Usa npm o yarn, o hace commit de `dist/`, `node_modules/`, `.env` o `.env.local`.
9. Refleja el origen en CORS (`origin: true`), habilita `credentials` con un origen que no venga del IAM o con `*`, deja CORS abierto teniendo `@bi/iam-sdk` 1.2.0 o superior, o lo cierra o instala el SDK sin preguntarle al usuario.
10. Importa `modules/` desde `common/`, o un módulo o cliente desde otro.
11. Lee `process.env` fuera de `src/config/` (salvo en tests).
12. Escribe un comentario fuera de las seis excepciones de §14 (informativo, intención, clarificación, advertencia de consecuencias, `TODO` con responsable y amplificación), o deja código comentado.

## 14. Convenciones

- **Idioma:** código, nombres de archivo y commits en **inglés**; documentación en **español**.
- **Nombres:** archivos en kebab-case con sufijo de rol (`portfolio-summary.service.ts`), clases en PascalCase y variables de entorno en UPPER_SNAKE_CASE.
- **TypeScript:** `strict`, sin `any` (usa `unknown` y acota), tipos de retorno explícitos en la API pública.
- **Commits:** Conventional Commits, ej. `feat(fiduprevisora/cartera): add summary endpoint`.
- **Comentarios** (criterio de *Clean Code*, **obligatorio**): el código se explica con buenos nombres. Un comentario solo se escribe si es una de estas seis excepciones: **informativo** (aclara algo críptico, como el patrón de una expresión regular o el formato de una fecha), **intención** (el porqué de una decisión de diseño que el código no refleja), **clarificación** de argumentos o retornos oscuros de librerías externas, **advertencia de consecuencias** (efectos secundarios graves o concurrencia), **`TODO`** (`TODO(<responsable>): ...`, con entrada en `docs/PENDIENTES.md`) y **amplificación** (resalta una línea que parece trivial y es crítica). Todo lo demás se borra: redundantes, desactualizados, código comentado, banners, historial y TSDoc que repite la firma. Al tocar un archivo, todos sus comentarios quedan conformes. Detalle: `harness/reference/comentarios.md`.
- **Configuración:** sin valores mágicos; todo lo configurable sale de `src/config/` y se valida al arrancar. `process.env` se lee **solo** en `src/config/configuration.ts`, que agrupa y tipa las variables (`AppConfig`); el resto del código usa `ConfigService<AppConfig, true>`. Los defaults no secretos, apuntando a local o DEV, viven en `src/config/env.defaults.ts`; los secretos no tienen valor por defecto. Lo verifican ESLint (`configBoundaries`) e `init.sh`. Detalle: `harness/reference/configuracion.md`.
- **Qué va en `.env`** (obligatorio): como máximo tres clases: (1) **secretos** (`DB_<NOMBRE>_PASSWORD`, credenciales de Redis, `IAM_CLIENT_SECRET`, tokens); (2) **valores por entorno sin default seguro** (`NODE_ENV`, `DB_<NOMBRE>_HOST`, `DB_<NOMBRE>_NAME`, `DB_<NOMBRE>_USER`, `DB_<NOMBRE>_SSL`, `HTTP_TRUST_PROXY` y `REDIS_URL` con `CACHE_ENABLED=true`); (3) **toggles operativos** (`CACHE_ENABLED`). El resto (`PORT`, `LOG_LEVEL`, `LOG_FORMAT`, `DATABASES`, `DB_<NOMBRE>_PORT`, `DB_<NOMBRE>_POOL_MAX`, `DB_<NOMBRE>_STATEMENT_TIMEOUT_MS`, `CACHE_DEFAULT_TTL_SECONDS`, `CACHE_KEY_PREFIX`, `CACHE_OP_TIMEOUT_MS`, `CORS_MAX_AGE_SECONDS`) va **solo** en `ENV_DEFAULTS`, con el nombre concreto de cada base (`DB_MAIN_PORT`; nunca claves con `*`): nunca en `.env`, en `.env.example` solo comentado como opcional y nunca en `REQUIRED_IN_PRODUCTION`, que se limita a `NODE_ENV`, `DB_<NOMBRE>_HOST`, `DB_<NOMBRE>_NAME`, `DB_<NOMBRE>_USER` y `DB_<NOMBRE>_PASSWORD`. Los orígenes de CORS no son variables: vienen del IAM (§9). Los secretos de `.env.example` usan `change-me`. `init.sh --strict` falla si no se cumple (`env.*`).

## 15. Cómo trabaja el agente

1. **Confirma el contrato con el humano antes de codificar:** cliente, módulo y segmento; conexión y tablas o vistas; columnas; filtros (tipos, obligatorios u opcionales); paginación (default y máximo); TTL de caché.
2. **Implementa** con el playbook correspondiente (§16).
3. **Definition of Done:**
   - [ ] Patrón §5 completo, con un spec por archivo
   - [ ] SQL solo en `.sql.ts` y parametrizado
   - [ ] `@IamAuth()` en el controller, `@RequirePermission` confirmado con el humano y `X-Cache` presente
   - [ ] Postman, `FRONT.md` y README del módulo actualizados
   - [ ] Entrada en `docs/EVOLUTIVO.md` (solo avance) y lo abierto en `docs/PENDIENTES.md`
   - [ ] Comentarios solo de las seis excepciones de §14 en cada archivo tocado (`harness/reference/comentarios.md`)
   - [ ] Variables nuevas clasificadas (§14): en `ENV_DEFAULTS` o, si son de las tres clases, en `.env.example` (secretos con `change-me`) y `.env.local`; validadas en `src/config/`
   - [ ] Decisión nueva registrada en `harness/decisiones/` (si aplica)
   - [ ] `./harness/init.sh` termina en 0 y sin advertencias nuevas
4. **Reporta** qué cambió, qué se probó y qué quedó pendiente. No afirmes que algo funciona sin verificarlo.
5. **Pregunta por el escaneo de seguridad:** al final de cada tarea, pregúntale al usuario si quiere lanzar el agente `seguridad` (`harness/agents/seguridad.md`), que busca vulnerabilidades en el proyecto y le entrega un informe. **Lo decide el usuario:** sin su sí no se lanza, y si dice que no, no insistas. Si lo lanza, entrégale el informe completo y pregúntale si los hallazgos van a `docs/PENDIENTES.md` o a una tarea de corrección.

Ante ambigüedad de negocio o datos, **pregunta**. No inventes columnas, tablas ni reglas.

**Multiagente:** el `lider` orquesta y habla con el humano, el `implementador` escribe el código y el `revisor` audita el plan y cada entrega; el `seguridad` escanea vulnerabilidades solo cuando el usuario lo lanza (§15.5). Máximo 3 rondas de revisión por tarea; después se escala al humano. Definiciones y modelos recomendados en `harness/agents/`. **Estado compartido:** `harness/progress.md`. Solo lo escribe el líder, desde `harness/reference/progress-plantilla.md`; los subagentes leen solo las secciones que necesitan.

## 16. Playbooks y referencias

| Tarea | Archivo |
|---|---|
| Orquestar con agentes | `harness/agents/lider.md`, `implementador.md`, `revisor.md` |
| Escanear vulnerabilidades (lo lanza el usuario) | `harness/agents/seguridad.md` |
| Crear la base NestJS | `harness/skills/nest-base/SKILL.md` (skill `nest-base`) |
| Crear un endpoint | `harness/playbooks/new-endpoint.md` |
| Crear un módulo o cliente | `harness/playbooks/new-module.md` |
| Agregar una conexión de BD | `harness/playbooks/add-database.md` |
| Autenticación con el SDK del IAM | `harness/playbooks/add-auth-sdk.md` |
| Actualizar Node a la última LTS | `harness/playbooks/update-node-lts.md` |
| Revisar un cambio | `harness/playbooks/review.md` |
| Variables de entorno | `harness/reference/configuracion.md` |
| SQL con `pg`: buenas prácticas | `harness/reference/sql.md` |
| Colección de Postman | `harness/reference/postman.md` |
| Comentarios en el código | `harness/reference/comentarios.md` |
| Envelope, errores, cabeceras, CORS, logging, health | `harness/reference/contrato-http.md` |
| Registrar una decisión | `harness/decisiones/README.md` |

## 17. Decisiones (base inmutable)

La base del harness (todo `harness/` salvo `harness/decisiones/`, `harness/arness.config.json` y `harness/progress.md`, más los puentes de la raíz) **no se edita para reflejar decisiones del proyecto.** Cada decisión (dependencia, excepción, convención, regla por cliente, cambio de contrato) es un archivo en `harness/decisiones/`:
- **Formato:** `harness/decisiones/NNNN-titulo-kebab.md`, desde `_plantilla.md`, y agregada al índice de `harness/decisiones/README.md`.
- **Estados:** `Propuesta` → `Aceptada` → `Reemplazada por NNNN` | `Obsoleta`. Solo `Aceptada` es vinculante.
- **Precedencia:** una decisión `Aceptada` prevalece sobre la base **solo dentro de su alcance**.
- **Inmutabilidad:** no se reescribe; se reemplaza con una nueva y en la anterior solo se actualiza el estado.

Un agente:
1. Lee las decisiones `Aceptada` relevantes antes de implementar.
2. Ante una decisión humana no cubierta por la base, o una aprobación de algo prohibido, redacta la decisión en `Propuesta` y pide que la acepten.
3. **Nunca** edita la base. `arness sync` detecta las ediciones y se detiene. Las mejoras al harness se proponen en el repo del paquete `@bi-analytics/arness-back` y llegan con una nueva versión.
