# Playbook: agregar una conexión de BD

Referencia: `AGENTS.md` §6 y §13.

1. **Confirmar con el humano:** el nombre lógico de la conexión (UPPER_SNAKE, ej. `REPORTS`) y qué módulos la usarán. Nunca pidas ni escribas credenciales reales en el código ni en el chat.
2. Agrega el nombre a `DATABASES` en `ENV_DEFAULTS` (`src/config/env.defaults.ts`, por ejemplo `DATABASES: 'MAIN,REPORTS'`). `DATABASES` no va en `.env` ni en `.env.example` (AGENTS.md §14).
3. Agrega en `.env.example` y `.env.local` **solo** las variables de la conexión que van en `.env`: `DB_<NOMBRE>_HOST`, `DB_<NOMBRE>_NAME`, `DB_<NOMBRE>_USER`, `DB_<NOMBRE>_PASSWORD` y `DB_<NOMBRE>_SSL`. En `.env.example` la contraseña es `change-me`. **No toques `.env`**: avisa al humano qué variables definir en cada entorno.
4. En `ENV_DEFAULTS` agrega `DB_<NOMBRE>_PORT`, `DB_<NOMBRE>_POOL_MAX` y `DB_<NOMBRE>_STATEMENT_TIMEOUT_MS` con el nombre concreto (`DB_REPORTS_PORT: '5432'`), y en `REQUIRED_IN_PRODUCTION` agrega `DB_<NOMBRE>_HOST`, `_NAME`, `_USER` y `_PASSWORD`. **Nunca claves con `*`** (`'DB_*_PORT'`).
5. Verifica que `parseDatabases` de `src/config/configuration.ts` arma el bloque de cada nombre de `DATABASES` en `AppConfig.databases`. Normalmente no requiere cambios de código. Nunca leas `DB_<NOMBRE>_*` con `process.env` fuera de `src/config/`.
6. En los repositories que la usen, inyecta el pool con `@Inject(getPoolToken('<NOMBRE>'))`.
7. Confirma que `/health` reporta la nueva conexión.
8. Documenta la conexión en el `README.md` de cada módulo que la use y en la tabla de conexiones de `docs/TECNICO.md` (solo nombre lógico y origen, nunca credenciales), y agrega una entrada en `docs/EVOLUTIVO.md`.
9. Corre `./harness/init.sh`.

Recuerda que el usuario de BD debe ser de solo lectura. El pool fuerza `default_transaction_read_only = on` como segunda barrera, no como única.
