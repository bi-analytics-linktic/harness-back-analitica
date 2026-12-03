# Playbook: revisar un cambio

Revisa el diff contra `AGENTS.md` y reporta cada hallazgo con archivo y línea, del más grave al menos grave.

## Bloqueantes

- [ ] SQL fuera de `*.sql.ts`, o valores concatenados o interpolados en SQL
- [ ] `ORDER BY` o nombres de columna que no salen de una allowlist
- [ ] Cualquier escritura, DDL o migración
- [ ] Un controller de `src/modules/` sin `@IamAuth()`, un endpoint que responde sin sesión, una autenticación distinta del SDK `@bi/iam-sdk` (access token, JWT propio, `Bearer`) o tokens devueltos al front
- [ ] CORS: con `@bi/iam-sdk` 1.2.0 o superior, los orígenes salen de `IAM_ORIGINS` (`buildCorsOptions(app.get(IAM_ORIGINS).corsOrigin, …)`, `origins: { source: 'iam', fallback: [] }` y `routes.allowedOrigins: 'iam'`); sin él, abierto solo con `buildCorsOptions(null, …)` y el usuario preguntado. Nunca `origin: true`, reflejar el `Origin`, `'*'` con credenciales, ni restos de `CORS_ORIGINS`
- [ ] `src/main.ts` sin `securityHeaders()`, o con `trust proxy` en `true` o en un número de saltos
- [ ] Tokens, contraseñas o secretos en logs, respuestas, código, commits o `postman/` (variables de credenciales con valor, `Bearer` o cookies)
- [ ] `pino-pretty` en `dependencies` (va en devDependencies) o `LOG_FORMAT=pretty` para producción
- [ ] Cambios en `.env`, o `.env.local` incluido en el commit
- [ ] `process.env` fuera de `src/config/` en código nuevo (salvo tests), o un secreto con valor por defecto en `configuration.ts` o `env.defaults.ts`
- [ ] Una dependencia nueva sin aprobación, o `@nestjs/observe`, `@nestjs/mau` u oxlint en `package.json` (telemetría externa y lint sin las reglas del harness)
- [ ] La API falla si Redis está caído o deshabilitado
- [ ] Se editó la base del harness (`AGENTS.md`, puentes o playbooks) en lugar de registrar la decisión en `harness/decisiones/`
- [ ] El cambio contradice una decisión `Aceptada` de `harness/decisiones/`, o toma una decisión nueva sin registrarla
- [ ] `./harness/init.sh` termina en 1 (crítico, `--strict` o `required`), o el cambio agrega advertencias nuevas respecto a la línea base
- [ ] Se silenció un chequeo en `harness/arness.config.json` sin aprobación humana o sin motivo

## Contrato y arquitectura

- [ ] Estructura del endpoint según §5, y regla de agrupación (más de 2 archivos del mismo tipo en una carpeta)
- [ ] Fronteras: `common/` no importa de `modules/` y ningún módulo importa de otro módulo o cliente
- [ ] El service depende de la interfaz del repository, no de `pg`
- [ ] SQL según `harness/reference/sql.md`: columnas de `.columns.ts` (sin `SELECT *`), sin consultas dentro de bucles (N+1), agregación en SQL y sin `values` en logs
- [ ] Envelope `{ data, meta? }` y errores `{ error: {...} }` con el status correcto
- [ ] Si cambió `.columns.ts` o los filtros, `FRONT.md` está actualizado y la versión de la clave de caché subió

## Completitud

- [ ] Un spec por archivo, incluidos los casos HIT/MISS/BYPASS
- [ ] Postman según `harness/reference/postman.md` (request en `<cliente>` › `<modulo>` con `{{baseUrl}}`), `FRONT.md` y el README del módulo actualizados
- [ ] Entrada nueva al final de `docs/EVOLUTIVO.md` (sin reescribir las anteriores), con fecha, hora y zona de Bogotá y el responsable (`git config user.name`) y lo abierto en `docs/PENDIENTES.md`
- [ ] `docs/EVOLUTIVO.md` no contiene pendientes, bloqueos, stoppers ni riesgos
- [ ] Variables nuevas según su clase (AGENTS.md §14, `configuracion.md` › Qué va en `.env`): secretos, valores por entorno sin default seguro y toggles en `.env.example` (secretos con `change-me`) y `.env.local`; el resto solo en `ENV_DEFAULTS` (en `.env.example`, como mucho comentado). Parser en `configuration.ts` con su spec, sin defaults que apunten a producción, y `REQUIRED_IN_PRODUCTION` sin variables con default. `init.sh` sin hallazgos `env.*` nuevos
- [ ] `./harness/init.sh` termina en 0 sin advertencias nuevas; las preexistentes se reportan, no se corrigen fuera de alcance
- [ ] Código en inglés, docs en español, commit con formato Conventional Commits
- [ ] Comentarios según `harness/reference/comentarios.md` (obligatorio, AGENTS.md §13.12): en cada archivo tocado, cada comentario es una de las seis excepciones (informativo, intención, clarificación de librería externa, advertencia de consecuencias, `TODO(<responsable>)` con entrada en `docs/PENDIENTES.md` o amplificación); sin código comentado, banners, comentarios redundantes o desactualizados, ni TSDoc que repite la firma; `init.sh` sin hallazgos `comments.*` nuevos
