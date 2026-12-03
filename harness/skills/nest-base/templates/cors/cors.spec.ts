// Plantilla del harness → src/config/cors.spec.ts
import { buildCorsOptions, type IamCorsOrigin, OPEN_CORS_WARNING, parseCorsMaxAge } from './cors.js';

describe('parseCorsMaxAge', () => {
  it('defaults to 600 and validates the range', () => {
    expect(parseCorsMaxAge(undefined)).toBe(600);
    expect(parseCorsMaxAge('120')).toBe(120);
    expect(() => parseCorsMaxAge('-1')).toThrow();
    expect(() => parseCorsMaxAge('abc')).toThrow();
  });
});

describe('buildCorsOptions', () => {
  const iamOrigin: IamCorsOrigin = (origin, callback) =>
    callback(null, origin === 'https://app.example.com');

  const decide = (
    origin: string | undefined,
    options = buildCorsOptions(iamOrigin, 600),
  ): boolean | undefined => {
    let result: boolean | undefined;
    (options.origin as IamCorsOrigin)(origin, (_err, allow) => (result = allow));
    return result;
  };

  it('with the IAM origins, allows only what the SDK allows, with credentials', () => {
    const options = buildCorsOptions(iamOrigin, 600);
    expect(options.origin).toBe(iamOrigin);
    expect(decide('https://app.example.com')).toBe(true);
    expect(decide('https://evil.example.com')).toBe(false);
    expect(options.credentials).toBe(true);
    expect(options.methods).toEqual(['GET', 'POST', 'OPTIONS']);
    expect(options.maxAge).toBe(600);
  });

  it('without the IAM origins, is open to any origin and never with credentials', () => {
    const options = buildCorsOptions(null, 600);
    expect(options.origin).toBe('*');
    expect(options.credentials).toBe(false);
    expect(options.methods).toEqual(['GET', 'POST', 'OPTIONS']);
  });

  it('names the SDK version that closes it', () => {
    expect(OPEN_CORS_WARNING).toContain('@bi/iam-sdk 1.2.0+');
  });
});
