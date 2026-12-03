// Plantilla del harness → test/cors.e2e-spec.ts
import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { buildCorsOptions, type IamCorsOrigin } from '../src/config/cors.js';

@Controller('probe')
class ProbeController {
  @Get()
  get(): { data: string } {
    return { data: 'ok' };
  }
}

const allowed = 'https://app.example.com';

// Stands in for the corsOrigin of the SDK's OriginsProvider (IAM_ORIGINS) with one registered origin.
const iamOrigin: IamCorsOrigin = (origin, callback) => callback(null, origin === allowed);

async function appWith(iam: IamCorsOrigin | null): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ controllers: [ProbeController] }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.enableCors(buildCorsOptions(iam, 600));
  await app.init();
  return app;
}

describe('CORS with the IAM origins (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await appWith(iamOrigin);
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers a preflight from an origin registered in the IAM, with credentials', async () => {
    const res = await request(app.getHttpServer())
      .options('/probe')
      .set('Origin', allowed)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'Authorization');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(allowed);
    expect(res.headers['access-control-allow-methods']).toBe('GET,POST,OPTIONS');
    expect(res.headers['access-control-allow-headers']).toBe(
      'Authorization,Content-Type,X-Request-Id',
    );
    expect(res.headers['access-control-max-age']).toBe('600');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('exposes X-Cache and X-Request-Id to allowed origins', async () => {
    const res = await request(app.getHttpServer()).get('/probe').set('Origin', allowed);
    expect(res.headers['access-control-allow-origin']).toBe(allowed);
    expect(res.headers['access-control-expose-headers']).toBe('X-Cache,X-Request-Id');
  });

  it('does not allow an origin the IAM does not list', async () => {
    const res = await request(app.getHttpServer())
      .options('/probe')
      .set('Origin', 'https://evil.example.com')
      .set('Access-Control-Request-Method', 'GET');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });
});

describe('CORS without @bi/iam-sdk 1.2.0+ (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await appWith(null);
  });

  afterAll(async () => {
    await app.close();
  });

  it('is open to any origin, without credentials', async () => {
    const res = await request(app.getHttpServer())
      .get('/probe')
      .set('Origin', 'https://any.example.com');
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });
});
