import { randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { startTestDatabase } from './utils/test-database.js';

const PASSWORD = 'correct horse battery';

// The database is shared by every test in this file: a unique email per test
// keeps them independent of each other and of the order they run in.
function uniqueEmail(): string {
  return `user-${randomUUID()}@example.com`;
}

describe('POST /auth/sign-up (e2e)', () => {
  let database: StartedPostgreSqlContainer;
  let app: INestApplication<App>;

  beforeAll(async () => {
    database = await startTestDatabase();
    // Imported only after the test database is up: ConfigModule.forRoot() reads
    // process.env when app.module.ts is evaluated.
    const { AppModule } = await import('./../src/app.module.js');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // The default scrypt cost (~0.3 s and 128 MiB per hash) only slows tests down.
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
  });

  function signUp(body: object) {
    return request(app.getHttpServer()).post('/auth/sign-up').send(body);
  }

  async function findStoredUsers(
    email: string,
  ): Promise<{ password_hash: string }[]> {
    return app
      .get(DataSource)
      .query('SELECT password_hash FROM users WHERE email = $1', [email]);
  }

  it('creates a user without signing in and returns it without the password hash', async () => {
    const email = uniqueEmail();

    const response = await signUp({ email, password: PASSWORD }).expect(201);

    // Exact shape: fails on any extra field, whatever it is called.
    expect(response.body).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      email,
      createdAt: expect.any(String),
    });
  });

  it('stores a scrypt hash, never the password itself', async () => {
    const email = uniqueEmail();

    await signUp({ email, password: PASSWORD }).expect(201);

    const [stored] = await findStoredUsers(email);
    expect(stored.password_hash).not.toContain(PASSWORD);
    expect(stored.password_hash).toMatch(/^\$scrypt\$/);
  });

  it('answers 409 when the email is already registered', async () => {
    const email = uniqueEmail();
    await signUp({ email, password: PASSWORD }).expect(201);

    const response = await signUp({
      email,
      password: 'another password',
    }).expect(409);

    expect(response.body).toMatchObject({
      statusCode: 409,
      message: 'Email is already registered',
    });
    expect(await findStoredUsers(email)).toHaveLength(1);
  });

  it('treats emails that differ only in case as the same (citext)', async () => {
    const email = uniqueEmail();
    await signUp({ email, password: PASSWORD }).expect(201);

    await signUp({ email: email.toUpperCase(), password: PASSWORD }).expect(
      409,
    );
  });

  it.each([
    ['a too short password', { email: uniqueEmail(), password: 'short' }],
    ['an invalid email', { email: 'not-an-email', password: PASSWORD }],
    ['a missing password', { email: uniqueEmail() }],
    [
      'an unknown field',
      { email: uniqueEmail(), password: PASSWORD, role: 'admin' },
    ],
  ])('answers 400 and creates nothing for %s', async (_case, body) => {
    await signUp(body).expect(400);

    if ('email' in body) {
      expect(await findStoredUsers(body.email)).toHaveLength(0);
    }
  });
});
