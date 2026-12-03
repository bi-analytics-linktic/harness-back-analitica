// Plantilla del harness → src/config/configuration.ts (AGENTS.md §14, harness/reference/configuracion.md).
// The only file that reads process.env (AGENTS.md §14): everything else gets AppConfig through
// ConfigService<AppConfig, true>, so configuration is validated once, at startup.
// Precedence, first value wins: real environment > .env.local > .env > ENV_DEFAULTS. CORS origins are
// not configured here: they come from the IAM through @bi/iam-sdk (src/config/cors.ts).
// Error messages name the variable, never its value: values may be secrets.
import { Logger } from '@nestjs/common';
import { isIP } from 'node:net';
import { type LogFormat, parseLogFormat } from '../common/logging/logger-options.js';
import { parseCorsMaxAge } from './cors.js';
import { ENV_DEFAULTS, REQUIRED_IN_PRODUCTION } from './env.defaults.js';

export type Env = Record<string, string | undefined>;

export interface DatabaseConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  ssl: boolean;
  poolMax: number;
  statementTimeoutMs: number;
}

export interface AppConfig {
  app: { nodeEnv: string; port: number; trustProxy: string | undefined };
  logging: { level: string; format: LogFormat };
  databases: Record<string, DatabaseConfig>;
  cache: {
    enabled: boolean;
    redisUrl: string | undefined;
    defaultTtlSeconds: number;
    keyPrefix: string;
    opTimeoutMs: number;
  };
  cors: { maxAgeSeconds: number };
}

export function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

export function databaseNames(env: Env): string[] {
  return (read(env, 'DATABASES') ?? '')
    .split(',')
    .map((name) => name.trim().toUpperCase())
    .filter(Boolean);
}

/** A blank variable counts as missing: `CACHE_ENABLED=` in .env also takes the default. */
export function resolveEnv(env: Env, defaults: Env = ENV_DEFAULTS): Env {
  return {
    ...env,
    ...Object.fromEntries(Object.entries(defaults).filter(([name]) => isBlank(env[name]))),
  };
}

export type EnvSource = 'env' | 'default';

export function envSources(env: Env, defaults: Env = ENV_DEFAULTS): [string, EnvSource][] {
  return Object.keys(defaults).map((name): [string, EnvSource] => [
    name,
    isBlank(env[name]) ? 'default' : 'env',
  ]);
}

/** Logs names and sources only, never values: they may be secrets. */
export function reportEnvSources(
  env: Env,
  logger: { log(message: string): void } = new Logger('Config'),
): void {
  for (const [name, source] of envSources(env)) {
    logger.log(`${name} → ${source}`);
  }
}

function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? undefined : value;
}

// Variables in ENV_DEFAULTS, DB_<NAME>_ included, are read without a fallback because resolveEnv
// already filled them. The fallback is only for optional values with no default (HTTP_TRUST_PROXY).
function fallbackOrThrow<T>(name: string, fallback: T | undefined): T {
  if (fallback === undefined) {
    throw new Error(`${name} is required`);
  }
  return fallback;
}

/** For secrets and per-environment values, which never have a default. Names the variable only. */
export function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(`${name} is required`);
  }
  return value;
}

export function text(env: Env, name: string, fallback?: string): string {
  return read(env, name) ?? fallbackOrThrow(name, fallback);
}

export function int(env: Env, name: string, fallback?: number): number {
  const raw = read(env, name);
  if (raw === undefined) return fallbackOrThrow(name, fallback);
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${name} must be an integer`);
  }
  return value;
}

export function positiveInt(env: Env, name: string, fallback?: number): number {
  const value = int(env, name, fallback);
  if (value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export function bool(env: Env, name: string, fallback?: boolean): boolean {
  const raw = read(env, name)?.toLowerCase();
  if (raw === undefined) return fallbackOrThrow(name, fallback);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new Error(`${name} must be true or false`);
}

/** Feature flags use on/off, not true/false, so they read as switches in .env files. */
export function onOff(env: Env, name: string, fallback?: boolean): boolean {
  const raw = read(env, name)?.toLowerCase();
  if (raw === undefined) return fallbackOrThrow(name, fallback);
  if (raw === 'on') return true;
  if (raw === 'off') return false;
  throw new Error(`${name} must be on or off`);
}

/** DATABASES 'MAIN,REPORTS' → one block per name, read from DB_MAIN_*, DB_REPORTS_*. */
export function parseDatabases(env: Env): Record<string, DatabaseConfig> {
  const names = databaseNames(env);
  if (names.length === 0) throw new Error('DATABASES is required');
  return Object.fromEntries(
    names.map((name): [string, DatabaseConfig] => {
      const key = (part: string): string => `DB_${name}_${part}`;
      return [
        name,
        {
          host: required(env, key('HOST')),
          port: positiveInt(env, key('PORT')),
          name: required(env, key('NAME')),
          user: required(env, key('USER')),
          password: required(env, key('PASSWORD')),
          ssl: bool(env, key('SSL')),
          poolMax: positiveInt(env, key('POOL_MAX')),
          statementTimeoutMs: positiveInt(env, key('STATEMENT_TIMEOUT_MS')),
        },
      ];
    }),
  );
}

export const TRUST_PROXY_NAMES: readonly string[] = ['loopback', 'linklocal', 'uniquelocal'];

/** IPv4/IPv6 address, optionally with a CIDR prefix (10.0.0.0/8, fd00::/8). */
function isIpOrSubnet(value: string): boolean {
  const [ip, bits, ...rest] = value.split('/');
  const version = isIP(ip);
  if (version === 0 || rest.length > 0) return false;
  if (bits === undefined) return true;
  const prefix = Number(bits);
  return /^\d+$/.test(bits) && prefix <= (version === 4 ? 32 : 128);
}

/**
 * Express 'trust proxy' value: loopback, linklocal, uniquelocal or IP/CIDR subnets, comma separated.
 * Empty means no proxy: req.ip is the socket address.
 * Never true nor a hop count: anyone reaching the app directly could forge X-Forwarded-For.
 */
export function parseTrustProxy(env: Env): string | undefined {
  const items = text(env, 'HTTP_TRUST_PROXY', '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length === 0) return undefined;
  for (const item of items) {
    if (!TRUST_PROXY_NAMES.includes(item) && !isIpOrSubnet(item)) {
      throw new Error(
        'HTTP_TRUST_PROXY accepts loopback, linklocal, uniquelocal or IP/CIDR subnets (never true or a hop count)',
      );
    }
  }
  return items.join(', ');
}

/** Reports every missing variable at once, so a deployment is fixed in a single round. */
function assertRequiredInProduction(rawEnv: Env, nodeEnv: string): void {
  if (nodeEnv !== 'production') return;
  const missing = REQUIRED_IN_PRODUCTION.filter((name) => isBlank(rawEnv[name]));
  if (missing.length > 0) {
    throw new Error(`${missing.join(', ')} must be defined in production`);
  }
}

/** Pure, without process.env, so tests can pass their own env object. */
export function buildConfiguration(rawEnv: Env): AppConfig {
  const env = resolveEnv(rawEnv);
  const nodeEnv = required(env, 'NODE_ENV');
  assertRequiredInProduction(rawEnv, nodeEnv);
  const cacheEnabled = bool(env, 'CACHE_ENABLED');
  return {
    app: { nodeEnv, port: positiveInt(env, 'PORT'), trustProxy: parseTrustProxy(env) },
    logging: {
      level: text(env, 'LOG_LEVEL'),
      format: parseLogFormat(env.LOG_FORMAT, nodeEnv),
    },
    databases: parseDatabases(env),
    cache: {
      enabled: cacheEnabled,
      redisUrl: cacheEnabled ? required(env, 'REDIS_URL') : read(env, 'REDIS_URL'),
      defaultTtlSeconds: positiveInt(env, 'CACHE_DEFAULT_TTL_SECONDS'),
      keyPrefix: text(env, 'CACHE_KEY_PREFIX'),
      opTimeoutMs: positiveInt(env, 'CACHE_OP_TIMEOUT_MS'),
    },
    cors: { maxAgeSeconds: parseCorsMaxAge(env.CORS_MAX_AGE_SECONDS) },
  };
}

/** ConfigModule `validate` hook: throwing here stops the app at startup. */
export function validateEnv(env: Record<string, unknown>): Record<string, unknown> {
  buildConfiguration(env as Env);
  return env;
}

export default (): AppConfig => {
  reportEnvSources(process.env);
  return buildConfiguration(process.env);
};
