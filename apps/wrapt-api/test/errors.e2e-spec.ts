import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { VALIDATION_FAILED_DETAIL } from '../src/errors/problem-details.js';
import { expectProblem } from './utils/expect-problem.js';
import { startTestDatabase } from './utils/test-database.js';

const TRUSTED_ORIGIN = 'https://wrapt.app';
const PASSWORD = 'correct horse battery';

// Every error reaches the client through ProblemDetailsFilter, but each one
// is thrown by a different part of the request pipeline: one test per part.
describe('error responses (e2e)', () => {
  let database: StartedPostgreSqlContainer;
  let app: INestApplication<App>;

  beforeAll(async () => {
    database = await startTestDatabase();
    process.env.TRUSTED_ORIGINS = TRUSTED_ORIGIN;
    // Imported only after the test database is up: ConfigModule.forRoot() reads
    // process.env when app.module.ts is evaluated.
    const { AppModule } = await import('./../src/app.module.js');
    const { setupApp } = await import('./../src/setup-app.js');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    // The same setup as main.ts: CSRF protection is part of it.
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
  });

  function signUp(body: object) {
    return request(app.getHttpServer()).post('/v1/auth/sign-up').send(body);
  }

  it('answers a route without its version with 404 (router)', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/sign-up')
      .send({});

    expectProblem(response, 404);
    expect(response.body).toMatchObject({ instance: '/auth/sign-up' });
  });

  it('answers an unknown route with 404 (router)', async () => {
    const response = await request(app.getHttpServer()).get('/no-such-route');

    expectProblem(response, 404);
    expect(response.body).toMatchObject({ instance: '/no-such-route' });
  });

  it('keeps the query string out of instance', async () => {
    const response = await request(app.getHttpServer()).get(
      '/no-such-route?token=secret',
    );

    expectProblem(response, 404);
    expect(response.body.instance).toBe('/no-such-route');
    expect(JSON.stringify(response.body)).not.toContain('secret');
  });

  it('answers invalid input with 400 and messages per field (ValidationPipe)', async () => {
    const response = await signUp({ email: 'not-an-email', password: 'short' });

    expectProblem(response, 400);
    expect(response.body).toMatchObject({
      detail: VALIDATION_FAILED_DETAIL,
      errors: {
        email: [expect.any(String)],
        password: [expect.any(String)],
      },
    });
  });

  it('answers a protected route without a session with 401 and a code (guard)', async () => {
    const response = await request(app.getHttpServer()).get('/v1/auth/me');

    expectProblem(response, 401);
    expect(response.body).toMatchObject({ code: 'missing_credentials' });
  });

  it('answers a cross-site write with 403 (CSRF check, before any middleware)', async () => {
    const response = await signUp({
      email: `user-${randomUUID()}@example.com`,
      password: PASSWORD,
    })
      .set('Origin', 'https://evil.example')
      .set('Sec-Fetch-Site', 'cross-site');

    // pino-http never ran: the filter itself resolved the request id
    expectProblem(response, 403);
  });

  it("keeps the client's request id on a refused cross-site write", async () => {
    const response = await signUp({})
      .set('Origin', 'https://evil.example')
      .set('Sec-Fetch-Site', 'cross-site')
      .set('X-Request-Id', 'client-42');

    expectProblem(response, 403);
    expect(response.body.requestId).toBe('client-42');
  });

  it('answers a duplicate email with 409 (service)', async () => {
    const email = `user-${randomUUID()}@example.com`;
    await signUp({ email, password: PASSWORD }).expect(201);

    const response = await signUp({ email, password: PASSWORD });

    expectProblem(response, 409);
    expect(response.body).toMatchObject({
      detail: 'Email is already registered',
    });
  });
});
