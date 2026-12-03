import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { createTestApp, type TestApp } from './utils/create-test-app.js';

describe('AppController (e2e)', () => {
  let testApp: TestApp;
  let app: INestApplication<App>;

  beforeAll(async () => {
    testApp = await createTestApp();
    app = testApp.app;
  });

  afterAll(async () => {
    await testApp?.close();
  });

  it('connects to the test database with migrations applied', async () => {
    const dataSource = app.get(DataSource);

    const [{ name }] = await dataSource.query<{ name: string }[]>(
      'SELECT current_database() AS name',
    );
    expect(name).toBe(testApp.database.getDatabase());

    const citext = await dataSource.query(
      `SELECT 1 FROM pg_extension WHERE extname = 'citext'`,
    );
    expect(citext).toHaveLength(1);
  });

  it('/status (GET)', () => {
    return request(app.getHttpServer())
      .get('/status')
      .expect(200)
      .expect('Hello World!');
  });

  it('keeps /status out of API versions', () => {
    return request(app.getHttpServer()).get('/v1/status').expect(404);
  });

  it('generates x-request-id when client sends none', () => {
    return request(app.getHttpServer())
      .get('/status')
      .expect(200)
      .expect('x-request-id', /^[0-9a-f-]{36}$/);
  });

  it('echoes a safe x-request-id from the client', () => {
    return request(app.getHttpServer())
      .get('/status')
      .set('x-request-id', 'test-123')
      .expect(200)
      .expect('x-request-id', 'test-123');
  });

  it('replaces an unsafe x-request-id', () => {
    return request(app.getHttpServer())
      .get('/status')
      .set('x-request-id', 'bad id !')
      .expect(200)
      .expect('x-request-id', /^[0-9a-f-]{36}$/);
  });
});
