// Plantilla del harness → src/config/env.defaults.ts (AGENTS.md §14, harness/reference/configuracion.md).
// Values are strings, as in a .env file: configuration.ts converts and validates them.
// Variables with a default here must not appear in .env or .env.example (only commented out as
// optional): init.sh reports them (harness/reference/configuracion.md, Qué va en .env).
// Never secrets nor values that differ per environment without a safe default (NODE_ENV,
// DB_MAIN_HOST, HTTP_TRUST_PROXY...): this file is versioned, and configuration.spec.ts fails if one appears.

// Every database in DATABASES declares its own keys by name, never with wildcards: a new REPORTS
// database adds DB_REPORTS_PORT, DB_REPORTS_POOL_MAX and DB_REPORTS_STATEMENT_TIMEOUT_MS here.
export const ENV_DEFAULTS = Object.freeze({
  PORT: '3000',
  LOG_LEVEL: 'info',
  LOG_FORMAT: 'json',
  DATABASES: 'MAIN',
  DB_MAIN_PORT: '5432',
  DB_MAIN_POOL_MAX: '10',
  DB_MAIN_STATEMENT_TIMEOUT_MS: '30000',
  CACHE_ENABLED: 'false',
  CACHE_DEFAULT_TTL_SECONDS: '300',
  CACHE_KEY_PREFIX: 'arness',
  CACHE_OP_TIMEOUT_MS: '200',
  CORS_MAX_AGE_SECONDS: '600',
} satisfies Record<string, string>);

/**
 * Only variables that production truly needs and that have no default here; each database adds its
 * DB_<NAME>_HOST, _NAME, _USER and _PASSWORD. Conditional ones, like REDIS_URL when
 * CACHE_ENABLED=true, are validated by their parser at startup instead.
 */
export const REQUIRED_IN_PRODUCTION: readonly string[] = Object.freeze([
  'NODE_ENV',
  'DB_MAIN_HOST',
  'DB_MAIN_NAME',
  'DB_MAIN_USER',
  'DB_MAIN_PASSWORD',
]);
