# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [SemVer](https://semver.org/lang/es/):
- **major:** cambios de estructura o rutas del harness, con migración en `arness sync`;
- **minor:** reglas, playbooks, skills o checks nuevos compatibles;
- **patch:** correcciones.

## [Sin publicar]

### Agregado
- **Sitio de documentación con VitePress** (ADR 0029), en `docs/`: guía, reglas, chequeos de `init.sh`, CLI, novedades por versión, changelog, referencias técnicas, recetas, agentes, skills, decisiones y hoja de ruta. Se genera desde los archivos del harness, sin copias; `pnpm docs:dev` y `pnpm docs:build`. No entra en el paquete.
- `docs/hoja-de-ruta.md`: única lista de trabajo abierto del paquete.
- Tests del sitio en `test/cli.test.mjs`; el CI compila el sitio.

### Cambiado
- README: las versiones de ejemplo pasan a `X.Y.Z` y sus secciones de instalación, uso, actualización y publicación se reutilizan en el sitio.
- `azure-pipelines.yml`: el comentario de cabecera ya no dice que un tag publica el paquete (la publicación es manual).

## [1.0.0] - 2026-11-11

### Cambiado (incompatible)
- **CORS con credenciales** (ADR 0019): `buildCorsOptions` usa `credentials: true`, permitido solo con la allowlist exacta de `CORS_ORIGINS`, para la sesión en cookies `HttpOnly` del SDK `@bi/iam-sdk`. AGENTS.md §9 y §13.9, `contrato-http.md`, `review.md` y el e2e de CORS.
- **Proxy de confianza por red** (ADR 0019): `HTTP_TRUST_PROXY` (`loopback`, `linklocal`, `uniquelocal` o IP/subred) reemplaza a `HTTP_TRUST_PROXY_HOPS`; la app no arranca con `true` ni con un número de saltos. `init.sh` (`security.trust-proxy`) advierte ambos casos en `main.ts` y `HTTP_TRUST_PROXY_HOPS` en `.env.example`.
- **Autenticación con el SDK del IAM** (ADR 0020): AGENTS.md §8 define `@bi/iam-sdk` como única forma de autenticación; el access token queda deprecado. Todo controller de `src/modules/` lleva `@IamAuth()` (§13.7, `review.md`), permisos con `@RequirePermission` y sin `IAM_ALLOWED_ROLES`. `@bi/iam-sdk` pasa a las dependencias aprobadas (§2). Rutas del SDK en `/api/v1/auth`.
- `new-endpoint.md` pide el permiso del IAM en el contrato, `@IamAuth()` en el controller y e2e de `401`/`403`.

### Agregado
- Playbook `add-auth-sdk.md`: instalar el SDK con aprobación, retirar la autenticación anterior, implementar, probar, documentar (advertencia en `FRONT.md`) y alerta ante endpoints sin autenticación.

### Eliminado
- **Autenticación, límite de intentos y monitor** (ADR 0018), para redefinir la autenticación con documentación nueva:
  - AGENTS.md §8 queda como aviso (la base no define autenticación); se quitan el monitor de §10, las prohibiciones del guard JWT y del monitor en §13, y `@nestjs/jwt`, `react` y `react-dom` de las dependencias aprobadas;
  - plantillas `templates/config/auth.ts`, `templates/security/login-attempts.ts`, `session-lifetime.ts` y `security.module.ts`, `templates/monitor/` y `templates/e2e/monitor.e2e-spec.ts`, con sus specs; playbook `new-monitor-widget.md`;
  - variables `ACCESS_TOKEN`, `JWT_*`, `AUTH_*` y `MONITOR_*`; secciones Autenticación y Monitor de `contrato-http.md` y `configuracion.md`;
  - `init.sh`: `src/common/auth` deja de ser obligatorio y se quitan `security.login-rate-limit`, `security.session-max-age`, `security.monitor-env` y `security.monitor-guard`; `doctor` pierde las novedades `monitor`, `login-rate-limit` y `session-max-age`.
- Se conservan `securityHeaders()` y `security.trust-proxy` (ahora en la novedad `security-headers`).

### Para proyectos existentes
- **CORS y proxy (ADR 0019):** cambia `credentials` a `true` en `src/config/cors.ts` solo cuando adoptes la autenticación del SDK. Reemplaza `HTTP_TRUST_PROXY_HOPS` por `HTTP_TRUST_PROXY` en `.env.example`, `.env.local`, cada entorno y `configuration.ts` (red privada: `loopback, uniquelocal`); `init.sh` lo advierte.
- **Retiro de autenticación y monitor (ADR 0018):** `init.sh` deja de exigir `src/common/auth` y deja de verificar el monitor. El código que ya tengas en `src/common/auth/` o `src/common/monitor/` no se toca: retirarlo es decisión del repo.

## [0.3.0] - 2026-10-26

### Agregado
- **Última LTS de Node** (ADR 0015): `init.sh` compara `.nvmrc` con la última LTS de `nodejs.org` y advierte `toolchain.node-lts` si hay un major más nuevo; sin red lo omite. `NODE_LTS_VERSION` fija la LTS de referencia (`off` desactiva). Playbook `update-node-lts.md`: el agente analiza el impacto, lo presenta y actualiza solo con aprobación humana. AGENTS.md §0 y §16, agente `lider` y pistas de `doctor`.
- **Endurecimiento de la autenticación** (ADR 0017), sin dependencias nuevas:
  - plantillas `templates/security/` (`LoginAttemptLimiter`, `securityHeaders()`, `sessionClaims` / `isSessionExpired` y `SecurityModule`) y `templates/config/auth.ts` (`parseAuthConfig`, bloque `auth` de la configuración), con specs;
  - límite de intentos por IP en `/auth/login` y `/monitor/login` (`429 TOO_MANY_ATTEMPTS` con `Retry-After`);
  - vida máxima de la sesión con `auth_time` (`401 SESSION_EXPIRED`);
  - cabeceras de seguridad en toda respuesta;
  - variables `AUTH_LOGIN_MAX_ATTEMPTS`, `AUTH_LOGIN_WINDOW_SECONDS`, `AUTH_SESSION_MAX_AGE_SECONDS` y `HTTP_TRUST_PROXY_HOPS`;
  - `init.sh`: `security.headers`, `security.trust-proxy`, `security.login-rate-limit`, y `security.session-max-age`; tres novedades de seguridad en `doctor`;
  - `auth.e2e-spec.ts` exige que la cookie del monitor y el refresh token no sirvan como `Bearer`.

### Cambiado
- El monitor comparte el límite de intentos del login: `templates/monitor/monitor.controller.ts` y `templates/e2e/monitor.e2e-spec.ts` usan `LoginAttemptLimiter`.
- `arness sync` solo anuncia las novedades hasta la versión que instala (antes también mostraba las de versiones posteriores presentes en el catálogo).
- **Evolutivo con hora y responsable** (ADR 0016): cada entrada de `docs/EVOLUTIVO.md` lleva fecha, hora y zona de Bogotá (`AAAA-MM-DD HH:mm -0500`) y el responsable (`git config user.name`). Plantilla, AGENTS.md §12, `new-endpoint`, `review.md`, `revisor` y `nest-base`.

### Para proyectos existentes
- `init.sh` puede mostrar la advertencia nueva `toolchain.node-lts`. No rompe nada: el agente propone el análisis y solo actualiza Node si lo apruebas. Si no, queda en `docs/PENDIENTES.md`.
- Las entradas existentes de `docs/EVOLUTIVO.md` no se reescriben: el formato nuevo aplica desde la siguiente entrega. Verifica que cada persona tenga `git config user.name`.
- **Seguridad:** `init.sh` mostrará `security.*` nuevos como advertencias y `pnpm arness doctor` los lista con sus pasos. Ninguna impide arrancar: los secretos actuales siguen sirviendo. Al adoptar la vida máxima de la sesión, los usuarios con un refresh token anterior deberán volver a iniciar sesión. Detrás de Azure App Service, define `HTTP_TRUST_PROXY_HOPS=1`. Avisa a frontend de `429 TOO_MANY_ATTEMPTS` y `401 SESSION_EXPIRED`.

## [0.2.0] - 2026-10-23

### Cambiado
- **Distribución por npm** (ADR 0013 y 0014, reemplaza a 0004): el paquete se publica en el registro público de npm como `@bi-analytics/arness-back`. Se instala con `pnpm add -D @bi-analytics/arness-back@X.Y.Z` (o `pnpm dlx @bi-analytics/arness-back@X.Y.Z init` en un repo sin `package.json`), sin acceso al repo de GitHub. La skill `nest-base` y el mensaje de `arness init` usan el nombre del paquete.
- `init.sh` ya no bloquea por defecto: los hallazgos son **advertencias** y termina en 0, con un resumen por categoría. Cada chequeo tiene un id (`categoria.nombre`).
- Única excepción crítica: `.env` o `.env.local` versionado en git sigue terminando en 1 y no se puede silenciar.
- AGENTS.md §0 y §15, agentes `lider`, `implementador` y `revisor`, y `review.md`: el agente reporta las advertencias y continúa, sin corregir lo que está fuera de alcance ni introducir advertencias nuevas.
- `arness sync` respalda la base anterior en `harness/.arness-backup/` antes de escribir y ya no modifica `.gitignore`. Sin cambios no crea respaldo.
- La skill `nest-base` verifica el proyecto nuevo con `./harness/init.sh --strict`. El CI del paquete también usa `--strict`.
- La detección de SQL fuera de `*.sql.ts` (ESLint e `init.sh`) reconoce consultas tras saltos de línea o `(` y las escrituras `INSERT INTO`, `UPDATE … SET`, `DELETE FROM` y `MERGE INTO`, sin marcar enums como `SELECT = 'x'` ni `'DELETE'` como método HTTP.
- AGENTS.md §5: la regla de agrupación cuenta archivos del mismo tipo **en una misma carpeta**, y los specs mínimos por endpoint son de controller, service, repository, sql y query DTO.
- El repo del paquete tiene `eslint` como devDependency para sus pruebas; el CI ejecuta `pnpm install --frozen-lockfile` antes de los tests. No afecta a los proyectos instalados.

### Agregado
- `init.sh --strict` (comportamiento anterior) y `--json` (salida para agentes y pipelines).
- `harness/arness.config.json` (opcional, del repo; `sync` no lo toca): `strict`, `ignore` con motivo y `required`.
- `arness rollback [--dry-run] [--force]`: restaura la base desde el último respaldo.
- `arness doctor [--full]`: qué le falta al proyecto para cumplir la versión instalada, sin modificar nada.
- `arness sync --diff`: diff línea a línea de cada archivo de la base.
- Tests de compatibilidad: sincronizar un proyecto instalado no cambia ningún archivo fuera de la base, `init.sh` sigue en 0 y `rollback` restaura la base exacta.
- ADR 0005.
- **CORS con allowlist por entorno** (ADR 0006): regla en AGENTS.md §9 y §13, detalle en `contrato-http.md`, variables `CORS_ORIGINS` (obligatoria en proyectos nuevos) y `CORS_MAX_AGE_SECONDS` en `configuracion.md`, plantilla `templates/cors/` (`cors.ts` + spec) y e2e `templates/e2e/cors.e2e-spec.ts` en `nest-base`. `init.sh`: `security.cors-env`, `security.cors` y `security.cors-open`. `review.md`: CORS abierto o con comodín es bloqueante.
- **Fronteras de arquitectura verificadas** (ADR 0007): plantilla `eslint.boundaries.mjs` (`@typescript-eslint/no-restricted-imports`, sin dependencias nuevas) que impide importar `modules/` desde `common/` y entre módulos o clientes. `init.sh`, sección Arquitectura: `architecture.eslint-boundaries`, `architecture.common-imports-modules`, `architecture.module-imports`, `architecture.grouping` y `architecture.endpoint-files`. Prueba `test/eslint-boundaries.test.mjs` con casos de imports prohibidos y permitidos.
- **Tablero monitor** (ADR 0008): `GET /monitor` renderizado en el servidor con React, sin JavaScript en el cliente, protegido por `ACCESS_TOKEN` con cookie de sesión y `MonitorSessionGuard`, cabeceras CSP, widgets `MonitorWidget` con el multi-provider `MONITOR_WIDGETS` y widget base `endpoints-total`. Plantillas `templates/monitor/` y `templates/e2e/monitor.e2e-spec.ts`, variables `MONITOR_ENABLED` y `MONITOR_SESSION_EXPIRES_IN`, playbook `new-monitor-widget.md`. `init.sh`: `security.monitor-env` y `security.monitor-guard`. `react` y `react-dom` pasan a dependencias aprobadas, solo para el monitor.
- **Configuración centralizada** (ADR 0009): `process.env` se lee solo en `src/config/configuration.ts` (plantilla `templates/config/` con `AppConfig`, `buildConfiguration` y spec; secretos sin valor por defecto). Regla §13.12 y §14 en AGENTS.md, sección "Dónde se leen las variables" en `configuracion.md`, `NODE_ENV` documentada. ESLint: `configBoundaries` en `eslint.boundaries.mjs` (`no-restricted-properties`). `init.sh`, sección Variables de entorno: `env.configuration-file`, `env.process-env` y `env.eslint`.
- **Formato de logs por entorno** (ADR 0010): `LOG_FORMAT=json|pretty` (default `json`; `pretty` rechazado con `NODE_ENV=production`). Plantilla `templates/logging/logger-options.ts` con spec: `buildLoggerParams`, `parseLogFormat`, `REDACT_PATHS` comunes, mensaje `MÉTODO ruta status duración` y `X-Request-Id` entrante solo si es seguro. `pino-pretty` aprobado solo como devDependency (AGENTS.md §2 y §10). `init.sh`, sección Logging: `logging.format-env` y `logging.pretty-production`.
- **Documentación del proyecto en `docs/`** (ADR 0011): plantillas `templates/docs/` con `TECNICO.md`, `EVOLUTIVO.md` (solo avance, una entrada por entrega) y `PENDIENTES.md` (pendientes, bloqueos, recomendaciones). AGENTS.md §4, §12 y §15, playbooks `new-endpoint`, `new-module`, `add-database` y `new-monitor-widget`, agentes y `review.md`. `FRONT.md` no cambia. `init.sh`: `docs.files`.
- **`arness doctor` con novedades por versión** (ADR 0012): catálogo `harness/reference/novedades.json` (tipo seguridad/recomendada/opcional, checks de `init.sh`, pasos, ADR y aprobación). `doctor` muestra versión instalada frente a la disponible, novedades por adoptar, adoptadas y declinadas, y el resto de los hallazgos; `--json` y `--since <versión>`. `harness/arness.config.json` acepta `declined` con motivo. `sync` anuncia las novedades de la versión destino. AGENTS.md §0 y agente `lider`: tras un `sync`, informar las novedades sin implementarlas.

### Para proyectos existentes
- **Instalación desde npm con nombre nuevo** (ADR 0014): quita la devDependency `@linktic/arness-back` (`git+https://...#vX.Y.Z`) con `pnpm remove @linktic/arness-back`, instala `pnpm add -D @bi-analytics/arness-back@0.2.0` y ejecuta `pnpm arness sync`.
- **No hay cambios obligatorios.** Después de `pnpm arness sync`, `./harness/init.sh` puede mostrar advertencias que antes eran fallos: el proyecto sigue funcionando igual.
- Ejecuta `pnpm arness doctor`: lista las novedades de esta versión por adoptar, con sus pasos. Adóptalas cuando convenga o declínalas con motivo en `harness/arness.config.json` → `declined`.
- Si tienes `.env` o `.env.local` en git, `init.sh` terminará en 1: sácalo del índice (`git rm --cached .env`) y rota los secretos.
- Si quieres el comportamiento anterior, crea `harness/arness.config.json` con `{ "strict": true }`.
- Si algo no te convence: `pnpm arness rollback`.
- **CORS:** `init.sh` advertirá `security.cors-env` / `security.cors` hasta que lo adoptes. Copia `harness/skills/nest-base/templates/cors/cors.ts` (y su spec) a `src/config/`, valida `CORS_ORIGINS` al arrancar, cambia `app.enableCors(...)` en `src/main.ts` por `app.enableCors(buildCorsOptions(...))` y agrega `CORS_ORIGINS` y `CORS_MAX_AGE_SECONDS` a `.env.example` y `.env.local`. Antes de desplegar, define en cada entorno los orígenes de los frontends que consumen la API: con la allowlist, un origen no listado deja de funcionar desde el navegador.
- **Fronteras:** copia `templates/eslint.boundaries.mjs` a la raíz e impórtala en `eslint.config.mjs` (`...architectureBoundaries`). Si aparecen imports entre módulos, mueve lo compartido a `src/common/`. Los hallazgos de `architecture.*` son advertencias: corrígelos cuando toques ese módulo.
- **Configuración centralizada:** copia `harness/skills/nest-base/templates/config/` (`configuration.ts` y su spec) a `src/config/`, regístrala con `ConfigModule.forRoot({ ..., load: [configuration] })` y cambia, módulo por módulo, cada `process.env.X` por `ConfigService<AppConfig, true>`. Actualiza `eslint.boundaries.mjs` desde la plantilla y agrega `...configBoundaries` en `eslint.config.mjs`. Mientras tanto, `init.sh` muestra `env.*` como advertencias.
- **Logs (opcional):** sin `LOG_FORMAT` todo sigue en JSON. Para el formato legible en desarrollo: `pnpm add -D pino-pretty` (aprobado como devDependency en AGENTS.md §2 desde esta versión), copia `templates/logging/` a `src/common/logging/`, usa `buildLoggerParams` en `LoggerModule.forRootAsync`, agrega `LOG_FORMAT=json` a `.env.example` y `LOG_FORMAT=pretty` a `.env.local`. El mensaje por request pasa a `MÉTODO ruta status duración`: revisa alertas que busquen el texto "request completed".
- **`docs/`:** copia `harness/skills/nest-base/templates/docs/` a `docs/`, completa `TECNICO.md` con lo que ya existe y, si quieres, resume en `EVOLUTIVO.md` lo entregado hasta hoy. `sync` no lo crea; hasta entonces `init.sh` muestra `docs.files` como advertencia.
- **Monitor (opcional):** requiere aprobar `react` y `react-dom` en el proyecto. Copia `templates/monitor/` a `src/common/monitor/`, registra `MonitorModule`, excluye `monitor` del prefijo global, haz que `JwtAuthGuard` omita `IS_MONITOR_ROUTE_KEY` y agrega `MONITOR_ENABLED=false` y `MONITOR_SESSION_EXPIRES_IN=15m`. Sin `src/common/monitor/`, `init.sh` no verifica nada del monitor.

## [0.1.0] - 2026-09-25

### Agregado
- CLI `arness`: `init`, `sync`, `status`, `verify` y `decision new`.
- Base del harness en `harness/`:
  - `AGENTS.md` e `init.sh`;
  - agentes `lider`, `implementador` y `revisor`;
  - skill `nest-base`;
  - playbooks, referencias y plantilla de `progress.md`.
- Esqueleto de `harness/decisiones/`, que pertenece al repo instalador.
- Puentes para Claude Code, Codex, Gemini CLI y Cursor, con copia automática donde no hay symlinks.
- Instalación desde git con tags `vX.Y.Z` (sin registro npm).
