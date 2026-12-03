// Plantilla del harness → src/config/configuration.spec.ts
import {
  buildConfiguration,
  envSources,
  databaseNames,
  type Env,
  int,
  onOff,
  positiveInt,
  reportEnvSources,
  resolveEnv,
  validateEnv,
} from './configuration.js';
import { ENV_DEFAULTS, REQUIRED_IN_PRODUCTION } from './env.defaults.js';

// Only what has no default: secrets and values that differ per environment.
const base: Env = {
  NODE_ENV: 'development',
  DB_MAIN_HOST: 'localhost',
  DB_MAIN_NAME: 'analytics',
  DB_MAIN_USER: 'readonly_user',
  DB_MAIN_PASSWORD: 'change-me',
  DB_MAIN_SSL: 'false',
};

const PER_ENVIRONMENT = /^(NODE_ENV|HTTP_TRUST_PROXY|REDIS_URL|DB_[A-Z0-9_]+_(HOST|NAME|USER|SSL))$/;

describe('ENV_DEFAULTS', () => {
  it('never provides secrets', () => {
    const secretLike = /SECRET|PASSWORD|TOKEN|API_KEY|PRIVATE|CREDENTIAL/;
    expect(Object.keys(ENV_DEFAULTS).filter((name) => secretLike.test(name))).toEqual([]);
  });

  it('only holds strings, as in a .env file', () => {
    expect(Object.values(ENV_DEFAULTS).every((value) => typeof value === 'string')).toBe(true);
  });

  it('never provides values that differ per environment without a safe default', () => {
    expect(Object.keys(ENV_DEFAULTS).filter((name) => PER_ENVIRONMENT.test(name))).toEqual([]);
  });

  it('declares each database by name, without wildcard keys', () => {
    const names = [...Object.keys(ENV_DEFAULTS), ...REQUIRED_IN_PRODUCTION];
    expect(names.filter((name) => name.includes('*'))).toEqual([]);
    for (const db of databaseNames(ENV_DEFAULTS)) {
      for (const part of ['PORT', 'POOL_MAX', 'STATEMENT_TIMEOUT_MS']) {
        expect(`DB_${db}_${part}` in ENV_DEFAULTS).toBe(true);
      }
      for (const part of ['HOST', 'NAME', 'USER', 'PASSWORD']) {
        expect(REQUIRED_IN_PRODUCTION).toContain(`DB_${db}_${part}`);
      }
    }
  });

  it('REQUIRED_IN_PRODUCTION only lists variables without a default', () => {
    expect(REQUIRED_IN_PRODUCTION.filter((name) => name in ENV_DEFAULTS)).toEqual([]);
    expect(REQUIRED_IN_PRODUCTION).not.toContain('REDIS_URL');
  });

  it('has no CORS origins: they come from the IAM through @bi/iam-sdk', () => {
    expect('CORS_ORIGINS' in ENV_DEFAULTS).toBe(false);
    expect(REQUIRED_IN_PRODUCTION).not.toContain('CORS_ORIGINS');
  });
});

describe('resolveEnv', () => {
  it('fills missing or blank variables and keeps the environment values', () => {
    const env = resolveEnv({ PORT: '  ', LOG_LEVEL: 'debug', OTHER: 'x' });
    expect(env.PORT).toBe(ENV_DEFAULTS.PORT);
    expect(env.LOG_LEVEL).toBe('debug');
    expect(env.OTHER).toBe('x');
    expect(env.NODE_ENV).toBeUndefined();
  });

  it('fills the defaults of each database declared by name', () => {
    expect(resolveEnv({})).toMatchObject({ DATABASES: 'MAIN', DB_MAIN_PORT: '5432' });
  });
});

describe('envSources / reportEnvSources', () => {
  it('reports env or default per variable, with names only', () => {
    expect(envSources({ PORT: '8080' })).toContainEqual(['PORT', 'env']);
    expect(envSources({ PORT: '8080' })).toContainEqual(['LOG_LEVEL', 'default']);
    expect(envSources({})).toContainEqual(['DB_MAIN_PORT', 'default']);

    const messages: string[] = [];
    reportEnvSources(
      { PORT: '8080', CACHE_KEY_PREFIX: 'very-secret-value' },
      { log: (m) => messages.push(m) },
    );
    expect(messages).toContain('PORT → env');
    expect(messages).toContain('LOG_LEVEL → default');
    expect(messages.join('\n')).not.toMatch(/8080|very-secret-value/);
  });
});

describe('helpers', () => {
  it('fail naming the variable when it is missing and has no fallback', () => {
    expect(() => int({}, 'MY_TIMEOUT_MS')).toThrow('MY_TIMEOUT_MS is required');
    expect(int({}, 'MY_TIMEOUT_MS', 10)).toBe(10);
  });

  it('positiveInt rejects zero, negatives and unsafe integers', () => {
    expect(() => positiveInt({ X: '0' }, 'X')).toThrow('X must be a positive integer');
    expect(() => positiveInt({ X: '-1' }, 'X')).toThrow('X must be a positive integer');
    expect(() => positiveInt({ X: '9007199254740993' }, 'X')).toThrow('X must be an integer');
  });

  it('onOff reads feature flags', () => {
    expect(onOff({ FEATURE_X: 'ON' }, 'FEATURE_X')).toBe(true);
    expect(onOff({}, 'FEATURE_X', false)).toBe(false);
    expect(() => onOff({ FEATURE_X: 'yes' }, 'FEATURE_X')).toThrow('FEATURE_X must be on or off');
  });
});

describe('buildConfiguration', () => {
  it('groups variables by topic and applies ENV_DEFAULTS', () => {
    const config = buildConfiguration(base);
    expect(config.app).toEqual({ nodeEnv: 'development', port: 3000, trustProxy: undefined });
    expect(config.logging).toEqual({ level: 'info', format: 'json' });
    expect(config.databases.MAIN).toEqual({
      host: 'localhost',
      port: 5432,
      name: 'analytics',
      user: 'readonly_user',
      password: 'change-me',
      ssl: false,
      poolMax: 10,
      statementTimeoutMs: 30000,
    });
    expect(config.cache).toEqual({
      enabled: false,
      redisUrl: undefined,
      defaultTtlSeconds: 300,
      keyPrefix: 'arness',
      opTimeoutMs: 200,
    });
    expect(config.cors).toEqual({ maxAgeSeconds: 600 });
  });

  it('respects the values from the environment', () => {
    const config = buildConfiguration({
      ...base,
      PORT: '8080',
      DATABASES: 'MAIN, reports',
      DB_MAIN_SSL: 'true',
      DB_REPORTS_HOST: 'replica',
      DB_REPORTS_PORT: '6432',
      DB_REPORTS_NAME: 'reports',
      DB_REPORTS_USER: 'ro',
      DB_REPORTS_PASSWORD: 'x',
      DB_REPORTS_SSL: 'true',
      DB_REPORTS_POOL_MAX: '4',
      DB_REPORTS_STATEMENT_TIMEOUT_MS: '15000',
      CACHE_ENABLED: 'true',
      REDIS_URL: 'redis://localhost:6379',
      CORS_MAX_AGE_SECONDS: '120',
    });
    expect(config.app.port).toBe(8080);
    expect(config.databases.MAIN.ssl).toBe(true);
    expect(config.databases.REPORTS).toMatchObject({ port: 6432, poolMax: 4 });
    expect(config.cache).toMatchObject({ enabled: true, redisUrl: 'redis://localhost:6379' });
    expect(config.cors.maxAgeSeconds).toBe(120);
  });

  it('fails without the secret DB_MAIN_PASSWORD and does not print any value', () => {
    const env = { ...base, DB_MAIN_PASSWORD: '' };
    expect(() => buildConfiguration(env)).toThrow('DB_MAIN_PASSWORD is required');
  });

  it.each(['NODE_ENV', 'DB_MAIN_SSL'])('fails without %s: it has no safe default', (name) => {
    expect(() => buildConfiguration({ ...base, [name]: '' })).toThrow(`${name} is required`);
  });

  it('lists every variable missing in production at once', () => {
    expect(() => buildConfiguration({ NODE_ENV: 'production', DB_MAIN_SSL: 'true' })).toThrow(
      'DB_MAIN_HOST, DB_MAIN_NAME, DB_MAIN_USER, DB_MAIN_PASSWORD must be defined in production',
    );
  });

  it('fails when a database in DATABASES has no DB_<NAME>_ defaults declared', () => {
    const reports = { DB_REPORTS_HOST: 'replica', DB_REPORTS_NAME: 'r', DB_REPORTS_USER: 'ro' };
    expect(() =>
      buildConfiguration({
        ...base,
        ...reports,
        DATABASES: 'MAIN,REPORTS',
        DB_REPORTS_PASSWORD: 'x',
        DB_REPORTS_SSL: 'false',
      }),
    ).toThrow('DB_REPORTS_PORT is required');
  });

  it('starts in production without CORS_ORIGINS: the origins come from the IAM', () => {
    const config = buildConfiguration({ ...base, NODE_ENV: 'production', DB_MAIN_SSL: 'true' });
    expect(config.app.nodeEnv).toBe('production');
  });

  it('accepts trusted proxies by network name or subnet', () => {
    const config = buildConfiguration({
      ...base,
      HTTP_TRUST_PROXY: 'loopback, uniquelocal,10.0.0.0/8',
    });
    expect(config.app.trustProxy).toBe('loopback, uniquelocal, 10.0.0.0/8');
  });

  it('requires REDIS_URL only when the cache is enabled', () => {
    expect(() => buildConfiguration({ ...base, CACHE_ENABLED: 'true' })).toThrow(
      'REDIS_URL is required',
    );
  });

  it('does not allow pretty logs in production', () => {
    expect(() =>
      buildConfiguration({
        ...base,
        NODE_ENV: 'production',
        LOG_FORMAT: 'pretty',
      }),
    ).toThrow('not allowed');
  });

  it.each([
    ['PORT', 'abc', /integer/],
    ['PORT', '0', /positive integer/],
    ['CACHE_ENABLED', 'yes', /true or false/],
    ['LOG_FORMAT', 'xml', /json or pretty/],
    ['CORS_MAX_AGE_SECONDS', '-1', /between 0 and 86400/],
    ['HTTP_TRUST_PROXY', 'true', /never true or a hop count/],
    ['HTTP_TRUST_PROXY', '1', /never true or a hop count/],
    ['HTTP_TRUST_PROXY', '10.0.0.0/33', /never true or a hop count/],
  ])('rejects %s=%p', (name, value, message) => {
    expect(() => buildConfiguration({ ...base, [name]: value })).toThrow(message);
  });
});

describe('validateEnv', () => {
  it('returns the raw env when valid and throws when not', () => {
    expect(validateEnv(base)).toBe(base);
    expect(() => validateEnv({ ...base, DB_MAIN_HOST: '' })).toThrow('DB_MAIN_HOST is required');
  });
});
