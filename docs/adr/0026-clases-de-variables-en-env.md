# 0026. `.env` solo con secretos, valores por entorno y toggles

- **Estado:** Aceptada (`CORS_ORIGINS` retirada por 0028: ya no es de la clase 2 ni de `REQUIRED_IN_PRODUCTION`)
- **Fecha:** 2026-12-02
- **Decidido por:** Equipo backend de Analítica (solicitud humana)
- **Alcance:** plantillas `templates/config/` (`env.defaults.ts`, `configuration.ts` y su spec) y `templates/env.example` (nueva); `configuracion.md`; AGENTS.md §6, §13.3, §14 y §15; `init.sh` (`env.*`, `structure.env-example`, `logging.*`); skill `nest-base`; playbooks `add-database.md`, `add-auth-sdk.md` y `review.md`; catálogo de novedades
- **Relación con la base:** Extiende ADR 0021 y reemplaza su definición de `REQUIRED_IN_PRODUCTION` ("variables con default local que producción debe definir"). Quita `logging.format-env` (ADR 0010): `LOG_FORMAT` ya no va en `.env.example`
- **Reemplaza a:** —

## Contexto

Con ADR 0021 los defaults quedaron en `ENV_DEFAULTS`, pero `.env.example` y los `.env` de cada despliegue seguían repitiendo todas las variables (`PORT`, `LOG_LEVEL`, tamaños de pool, TTL…). Un valor repetido en cada entorno se desalinea sin que nadie lo note, y el `.env` deja de mostrar lo que de verdad cambia entre ambientes. El equipo pidió que en `.env` vayan solo las variables importantes.

## Decisión

**`.env` contiene, como máximo, tres clases de variables:**
1. **Secretos:** `DB_<NOMBRE>_PASSWORD`, credenciales de Redis, `IAM_CLIENT_SECRET` y cualquier token.
2. **Valores que cambian entre entornos y no admiten default seguro:** `NODE_ENV`, `DB_<NOMBRE>_HOST`, `DB_<NOMBRE>_NAME`, `DB_<NOMBRE>_USER`, `DB_<NOMBRE>_SSL`, `CORS_ORIGINS`, `HTTP_TRUST_PROXY` y `REDIS_URL` cuando `CACHE_ENABLED=true`.
3. **Toggles operativos que difieren por entorno:** `CACHE_ENABLED`.

**Todo lo demás vive solo en `ENV_DEFAULTS`:** `PORT`, `LOG_LEVEL`, `LOG_FORMAT`, `DATABASES`, `DB_<NOMBRE>_PORT`, `DB_<NOMBRE>_POOL_MAX`, `DB_<NOMBRE>_STATEMENT_TIMEOUT_MS`, `CACHE_DEFAULT_TTL_SECONDS`, `CACHE_KEY_PREFIX`, `CACHE_OP_TIMEOUT_MS` y `CORS_MAX_AGE_SECONDS`. No aparece en `.env`, ni en `.env.example` salvo comentada como opcional, ni en `REQUIRED_IN_PRODUCTION`. Si un despliegue necesita otro valor, lo define en su entorno (pipeline o contenedor), que sigue teniendo precedencia, o se cambia el default en el código.

- **Cada base se declara por su nombre, sin comodines:** `ENV_DEFAULTS` lleva `DB_MAIN_PORT`, `DB_MAIN_POOL_MAX` y `DB_MAIN_STATEMENT_TIMEOUT_MS`, y `REQUIRED_IN_PRODUCTION` lleva `DB_MAIN_HOST`, `_NAME`, `_USER` y `_PASSWORD`. Una base nueva agrega las suyas. Nunca claves con `*` (`'DB_*_PORT'`): esconden qué variables existen. Los parsers leen esas variables sin `fallback`, así que una base sin sus claves no arranca.
- **`NODE_ENV` y `DB_<NOMBRE>_SSL` dejan de tener default:** son de la clase 2 y la app no arranca sin ellas. `CACHE_ENABLED` conserva su default `false`, porque la caché es degradable.
- **`REQUIRED_IN_PRODUCTION`** se limita a las obligatorias reales: `NODE_ENV`, `DB_<NOMBRE>_HOST`, `DB_<NOMBRE>_NAME`, `DB_<NOMBRE>_USER`, `DB_<NOMBRE>_PASSWORD` y `CORS_ORIGINS`. Nunca incluye una variable con default. Las condicionales (`REDIS_URL`) las valida su parser al arrancar. En producción, la app informa de una vez todas las que faltan.
- **Secretos:** `.env.example` usa el placeholder `change-me` (o vacío) y el `.env` real nunca se commitea (ya era un fallo crítico de `init.sh`).
- **`.env.local`** (solo desarrollo, nunca versionado ni desplegado) puede sobrescribir defaults para depurar en local, como `LOG_FORMAT=pretty` o `LOG_LEVEL=debug`.

## Consecuencias

- `init.sh` agrega `env.defaults-only` (variables de `ENV_DEFAULTS` activas en `.env.example` o `.env`, solo nombres), `env.example-secrets` (secretos de `.env.example` sin `change-me`, sin mostrar el valor), `env.defaults-content` (secretos o variables de clase 2 en `ENV_DEFAULTS`) y `env.required-in-production`. Son advertencias por defecto y fallan con `--strict`.
- `structure.env-example` exige `NODE_ENV`, `CACHE_ENABLED`, `REDIS_URL` y `DB_<NOMBRE>_HOST|NAME|USER|PASSWORD|SSL`; los nombres de las bases salen de `DATABASES` en `src/config/env.defaults.ts`. Ya no exige `PORT`, `DATABASES` ni `DB_<NOMBRE>_PORT`, y se quita `logging.format-env`.
- Los despliegues existentes deben definir `NODE_ENV` y `DB_<NOMBRE>_SSL` antes de adoptar la plantilla, y retirar de su `.env` las variables que pasan a `ENV_DEFAULTS`. Si un entorno usaba un valor distinto del default, se mueve antes al entorno del despliegue o al default. Novedad `env-classes` en `arness doctor`.
- Un proyecto con varias bases declara `DATABASES: 'MAIN,REPORTS'` en `ENV_DEFAULTS`: agregar una conexión es un cambio de código, como ya lo era su `getPoolToken`.

## Alternativas descartadas

- **Mantener todas las variables en `.env.example` con su valor:** es lo que causaba la duplicación y la deriva entre entornos.
- **Default `development` para `NODE_ENV`:** un despliegue sin la variable arrancaría como desarrollo, con los orígenes locales de CORS y logs legibles.
- **Claves con comodín (`'DB_*_PORT'`) que se expanden por cada base:** menos líneas, pero esconden qué variables existen y exigen lógica de expansión. El equipo prefiere el nombre concreto de cada base.
- **Un objeto aparte para los defaults por base de datos:** dos lugares para los defaults.
- **Prohibir también en `.env.local` las variables de `ENV_DEFAULTS`:** quita el formato legible y el nivel `debug` en local sin beneficio, porque `.env.local` nunca se despliega.
