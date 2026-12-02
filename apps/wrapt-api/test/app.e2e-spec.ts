import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { startTestDatabase } from './utils/test-database.js';

describe('AppController (e2e)', () => {
  let database: StartedPostgreSqlContainer;
  let AppModule: typeof import('./../src/app.module.js').AppModule;
  let setupApp: typeof import('./../src/setup-app.js').setupApp;
  let app: INestApplication<App>;

  beforeAll(async () => {
    database = await startTestDatabase();
    // Imported only after the test database is up: ConfigModule.forRoot() reads
    // process.env when app.module.ts is evaluated, so a static import at the top
    // would capture the local .env database instead of the container.
    ({ AppModule } = await import('./../src/app.module.js'));
    ({ setupApp } = await import('./../src/setup-app.js'));
  });

  afterAll(async () => {
    await database.stop();
  });

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    // The same setup as main.ts: versioning decides which paths exist.
    setupApp(app);
    await app.init();
  });

  it('connects to the test database with migrations applied', async () => {
    const dataSource = app.get(DataSource);

    const [{ name }] = await dataSource.query<{ name: string }[]>(
      'SELECT current_database() AS name',
    );
    expect(name).toBe(database.getDatabase());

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

  afterEach(async () => {
    await app.close();
  });
});
