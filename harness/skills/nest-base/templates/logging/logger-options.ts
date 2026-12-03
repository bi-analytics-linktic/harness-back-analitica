// Plantilla del harness → src/common/logging/logger-options.ts (AGENTS.md §10, harness/reference/contrato-http.md "Logging").
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import type { Params } from 'nestjs-pino';

export const LOG_FORMATS = ['json', 'pretty'] as const;
export type LogFormat = (typeof LOG_FORMATS)[number];

export interface LoggingConfig {
  level: string;
  format: LogFormat;
}

/** Applies to both formats: pretty output is redacted exactly like JSON. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
];

/** 1–128 chars of letters, digits, dot, underscore or dash: anything else could inject into logs. */
const REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;

export const PRETTY_OPTIONS = {
  colorize: true,
  singleLine: true,
  translateTime: 'SYS:HH:MM:ss',
  ignore: 'pid,hostname,req,res,requestId,responseTime',
  messageFormat: '[{requestId}] {msg}',
};

export function parseLogFormat(raw: string | undefined, nodeEnv: string): LogFormat {
  const value = (raw ?? '').trim().toLowerCase() || 'json';
  if (!(LOG_FORMATS as readonly string[]).includes(value)) {
    throw new Error('LOG_FORMAT must be json or pretty');
  }
  if (value === 'pretty' && nodeEnv === 'production') {
    throw new Error('LOG_FORMAT=pretty is not allowed with NODE_ENV=production');
  }
  return value as LogFormat;
}

/** pino-pretty is a devDependency: images built for production do not include it. */
export function isPrettyInstalled(): boolean {
  try {
    // ESM has no global require: createRequire resolves the package from this file's location.
    createRequire(import.meta.url).resolve('pino-pretty');
    return true;
  } catch {
    return false;
  }
}

export function requestId(req: IncomingMessage, res: ServerResponse): string {
  const header = req.headers['x-request-id'];
  const incoming = typeof header === 'string' ? header.trim() : '';
  const id = REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', id);
  return id;
}

/** Falls back to JSON when pino-pretty is not installed, as in production images. */
export function buildLoggerParams(
  config: LoggingConfig,
  prettyInstalled = isPrettyInstalled(),
): Params {
  const pretty = config.format === 'pretty' && prettyInstalled;
  return {
    pinoHttp: {
      level: config.level,
      genReqId: requestId,
      // genReqId is requestId(), which always returns a string.
      customProps: (req) => ({ requestId: req.id as string }),
      customSuccessMessage: (req, res, responseTime) =>
        `${req.method} ${req.url} ${res.statusCode} ${Math.round(responseTime)}ms`,
      customErrorMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode} failed`,
      redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
      ...(pretty ? { transport: { target: 'pino-pretty', options: PRETTY_OPTIONS } } : {}),
    },
  };
}
