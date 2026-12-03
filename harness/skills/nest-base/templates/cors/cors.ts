// Plantilla del harness → src/config/cors.ts (AGENTS.md §9, harness/reference/contrato-http.md "CORS").
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export const CORS_METHODS = ['GET', 'POST', 'OPTIONS'];
export const CORS_ALLOWED_HEADERS = ['Authorization', 'Content-Type', 'X-Request-Id'];
export const CORS_EXPOSED_HEADERS = ['X-Cache', 'X-Request-Id'];
export const CORS_DEFAULT_MAX_AGE_SECONDS = 600;

/** Minimum @bi/iam-sdk version that serves the front origins registered in the IAM (IAM_ORIGINS). */
export const IAM_ORIGINS_MIN_SDK_VERSION = '1.2.0';

export const OPEN_CORS_WARNING =
  `CORS is open to any origin, without credentials: install @bi/iam-sdk ${IAM_ORIGINS_MIN_SDK_VERSION}+ ` +
  'to take the front origins from the IAM (harness/playbooks/add-auth-sdk.md)';

/** The corsOrigin of the OriginsProvider that @bi/iam-sdk registers as IAM_ORIGINS. */
export type IamCorsOrigin = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
) => void;

export function parseCorsMaxAge(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return CORS_DEFAULT_MAX_AGE_SECONDS;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0 || value > 86400) {
    throw new Error('CORS_MAX_AGE_SECONDS must be an integer between 0 and 86400');
  }
  return value;
}

/**
 * With the IAM origins, credentials is true because the session lives in HttpOnly cookies: it is safe
 * only because the SDK allows the exact origins registered in the IAM, never the reflected Origin.
 * Without them (iamOrigin null) CORS stays open with '*' and WITHOUT credentials: browsers never
 * send the session cookies with '*', so another site cannot use a user's session.
 */
export function buildCorsOptions(
  iamOrigin: IamCorsOrigin | null,
  maxAgeSeconds: number,
): CorsOptions {
  const common = {
    methods: CORS_METHODS,
    allowedHeaders: CORS_ALLOWED_HEADERS,
    exposedHeaders: CORS_EXPOSED_HEADERS,
    maxAge: maxAgeSeconds,
    optionsSuccessStatus: 204,
  };
  if (iamOrigin === null) {
    return { ...common, origin: '*', credentials: false };
  }
  return { ...common, origin: iamOrigin, credentials: true };
}
