// Plantilla del harness → src/common/security/security-headers.spec.ts
// Runs on a Nest app (platform-express) instead of importing express directly: with pnpm, express
// is a transitive dependency of @nestjs/platform-express and cannot be imported from the project.
import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { API_SECURITY_HEADERS, securityHeaders } from './security-headers.js';

@Controller('api/v1/ping')
class PingController {
  @Get()
  ping(): { data: string } {
    return { data: 'pong' };
  }
}

describe('securityHeaders', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [PingController] }).compile();
    app = moduleRef.createNestApplication();
    app.use(securityHeaders());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('sends every security header and hides X-Powered-By', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/ping');
    expect(res.status).toBe(200);
    for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
      expect(res.headers[name.toLowerCase()]).toBe(value);
    }
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('also covers responses that are not handled by a route', async () => {
    const res = await request(app.getHttpServer()).get('/missing');
    expect(res.status).toBe(404);
    expect(res.headers['x-frame-options']).toBe('DENY');
  });
});
