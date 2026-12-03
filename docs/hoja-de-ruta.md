# Hoja de ruta

Lo que falta en el harness: pendientes, ideas aprobadas y deuda conocida. Es la **única lista** de trabajo abierto del paquete; lo que se acuerda en un chat o una reunión se anota aquí.

**Cómo se mantiene:**
- Al cerrar una tarea que deja algo abierto, se agrega una fila en *Pendiente*, con fecha y contexto.
- Lo que se empieza pasa a *En curso*; lo que se termina pasa a *Resuelto*, con la versión en que salió.
- Si un pendiente necesita una decisión de diseño, se enlaza su ADR.

Prioridad: **Alta** (bloquea o confunde a quien usa el paquete), **Media** (mejora clara) y **Baja** (cuando haya tiempo).

## En curso

| Desde | Qué | Contexto |
|---|---|---|
| 2026-12-03 | Sitio de documentación con VitePress | [ADR 0029](/adr/0029-sitio-de-documentacion-con-vitepress). Falta decidir dónde se publica (ver *Pendiente*). |

## Pendiente

| Desde | Prioridad | Qué | Contexto |
|---|---|---|---|
| 2026-12-03 | Alta | Sección `1.1.0` del CHANGELOG | La 1.1.0 se publicó sin ella. Debe cubrir los ADR 0023 a 0028, las novedades `iam-cors`, `env-classes`, `comment-rules`, `security-agent`, `postman-standard` y `no-telemetry`, y la sección *Para proyectos existentes*: quitar `CORS_ORIGINS` de cada entorno, registrar los orígenes del front en el IAM y definir `NODE_ENV` y `DB_<NOMBRE>_SSL`. Sale con la próxima versión. |
| 2026-12-03 | Alta | Decidir dónde se publica este sitio | Azure Static Web Apps o GitHub Pages, desde el pipeline al crear un tag. `DOCS_BASE` fija la ruta base si no se sirve en la raíz. |
| 2026-12-03 | Media | Endurecer la detección de CORS en `init.sh` | Hoy pasan sin reporte: dos `enableCors` en `main.ts`, `IAM_ORIGINS` importado pero sin usar en `enableCors`, variables con otro nombre (`API_ORIGIN`, `ALLOWED_ORIGINS`, `*_ORIGIN`) y restos en `.env.local`. Ver [Flujo de CORS](/guia/flujo-cors#_7-lo-que-revisa-init-sh). |
| 2026-12-03 | Media | Probar las plantillas en un proyecto real en CI | Los specs de `nest-base/templates` se prueban sin Nest, y `templates/e2e/cors.e2e-spec.ts` nunca se ha ejecutado. Un job que cree un proyecto con `nest-base` y corra `pnpm test` y `pnpm test:e2e` cerraría el hueco. |
| 2026-12-03 | Media | Hooks de Claude Code y Codex | Las reglas críticas hoy son texto. `PreToolUse`: bloquear la lectura de `.env` y `.env.local`, `npm`, `yarn` y `git add .env`. `Stop`: correr `init.sh --quick --json` y no dejar terminar con fallos o advertencias nuevas. Requiere ADR. |
| 2026-12-03 | Media | Test de identificadores retirados y enlaces | Un test que falle si reaparecen en `harness/` nombres retirados (`CORS_ORIGINS`, `resolveCorsOrigins`, `IAM_ALLOWED_ROLES`, `ACCESS_TOKEN`…) o si un documento enlaza a un archivo que no existe. |
| 2026-12-03 | Media | Revisar la skill `commit-hygiene` | Es una skill de terceros (Engram, Apache-2.0) para quienes contribuyen a ese proyecto: enlaza un `CONTRIBUTING.md` que no existe aquí y se distribuye a todos los backends. Decidir si se adapta al equipo o se retira. |
| 2026-12-03 | Baja | `AGENTS.md` como mapa | Tiene unas 250 líneas. Dejar el mapa, los comandos, §0 y §13, y llevar el detalle de §5, §12 y §14 a `harness/reference/`. Es un cambio de estructura: evaluar si va en una versión major. |
| 2026-12-03 | Baja | Detectar bucles del agente | El límite de 3 intentos es solo texto. Podría contarse en `harness/progress.md` o con el hook `Stop`. |

## Resuelto

| Versión | Qué |
|---|---|
| Próxima | Comentario de `azure-pipelines.yml`: ya no dice que un tag publica el paquete |
| 1.1.0 | CORS con los orígenes del IAM ([ADR 0028](/adr/0028-cors-con-origenes-del-iam)) |
| 1.1.0 | Agente `seguridad` que lanza el usuario ([ADR 0027](/adr/0027-agente-de-seguridad)) |
| 1.1.0 | Clases de variables en `.env` ([ADR 0026](/adr/0026-clases-de-variables-en-env)) |
| 1.1.0 | Reglas de comentarios obligatorias ([ADR 0025](/adr/0025-reglas-de-comentarios)) |
