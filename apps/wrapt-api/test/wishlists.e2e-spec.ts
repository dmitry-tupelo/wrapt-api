import { randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { expectProblem } from './utils/expect-problem.js';
import { startTestDatabase } from './utils/test-database.js';

const PASSWORD = 'correct horse battery';
const SESSION_COOKIE = '__Host-sid';
// A well-formed UUIDv7 that no row has: it passes ParseUUIDPipe and reaches
// the database. randomUUID() would not do, it makes v4 ids, which the pipe
// rejects with 400 before the service runs.
const MISSING_ID = '01900000-0000-7000-8000-000000000000';

type WishlistBody = {
  id: string;
  title: string;
  description: string | null;
  occasion: string;
  eventDate: string | null;
  visibility: string;
  createdAt: string;
  updatedAt: string;
};

// Owner isolation is what this file is about: every wishlist route must treat
// another user's list exactly like a list that does not exist. Field rules are
// covered by the DTO unit tests and are not repeated here.
describe('wishlists (e2e)', () => {
  let database: StartedPostgreSqlContainer;
  let app: INestApplication<App>;

  beforeAll(async () => {
    database = await startTestDatabase();
    // Imported only after the test database is up: ConfigModule.forRoot() reads
    // process.env when app.module.ts is evaluated.
    const { AppModule } = await import('./../src/app.module.js');
    const { setupApp } = await import('./../src/setup-app.js');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // The default scrypt cost only slows tests down.
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();

    app = moduleRef.createNestApplication();
    // The same setup as main.ts, so the tests run the app as it runs in production.
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await database?.stop();
  });

  function http() {
    return request(app.getHttpServer());
  }

  // Signs up and signs in a new user, returns the "name=value" part of the
  // session cookie. A fresh user per test keeps tests independent of order.
  // The cookie is sent by hand: it is Secure, and an agent would keep it
  // to itself over plain HTTP.
  async function signedInUser(): Promise<string> {
    const body = {
      email: `owner-${randomUUID()}@example.com`,
      password: PASSWORD,
    };
    await http().post('/v1/auth/sign-up').send(body).expect(201);
    const response = await http()
      .post('/v1/auth/sign-in')
      .send(body)
      .expect(200);

    const header = response.headers['set-cookie'] as unknown as string[];
    const line = header.find((l) => l.startsWith(`${SESSION_COOKIE}=`));
    if (!line) throw new Error('sign-in set no session cookie');
    return line.split(';')[0];
  }

  async function createWishlist(
    cookie: string,
    body: object = { title: 'Birthday 30' },
  ): Promise<WishlistBody> {
    const response = await http()
      .post('/v1/wishlists')
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    return response.body as WishlistBody;
  }

  function getWishlist(cookie: string, id: string) {
    return http().get(`/v1/wishlists/${id}`).set('Cookie', cookie);
  }

  describe('POST /wishlists', () => {
    it('creates a list with defaults and never exposes the owner', async () => {
      const alice = await signedInUser();

      const response = await http()
        .post('/v1/wishlists')
        .set('Cookie', alice)
        .send({ title: '  Birthday 30  ' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.any(String),
        title: 'Birthday 30',
        description: null,
        occasion: 'other',
        eventDate: null,
        visibility: 'private',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('answers 400 for an owner id in the body', async () => {
      const alice = await signedInUser();
      const bob = await signedInUser();
      const bobsList = await createWishlist(bob);

      const response = await http()
        .post('/v1/wishlists')
        .set('Cookie', alice)
        .send({ title: 'x', ownerId: bobsList.id });

      expectProblem(response, 400);
    });
  });

  describe('GET /wishlists', () => {
    it('returns only the caller’s lists, newest first', async () => {
      const alice = await signedInUser();
      const bob = await signedInUser();
      const first = await createWishlist(alice, { title: 'first' });
      const second = await createWishlist(alice, { title: 'second' });
      await createWishlist(bob, { title: 'bob’s' });

      const response = await http().get('/v1/wishlists').set('Cookie', alice);

      expect(response.status).toBe(200);
      expect(response.body.map((w: WishlistBody) => w.id)).toEqual([
        second.id,
        first.id,
      ]);
    });

    it('returns an empty array for a user without lists', async () => {
      const carol = await signedInUser();

      const response = await http().get('/v1/wishlists').set('Cookie', carol);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });
  });

  describe('GET /wishlists/:id', () => {
    it('returns the caller’s list', async () => {
      const alice = await signedInUser();
      const list = await createWishlist(alice);

      const response = await getWishlist(alice, list.id);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(list);
    });
  });

  describe('PATCH /wishlists/:id', () => {
    it('changes only the fields sent and moves updatedAt', async () => {
      const alice = await signedInUser();
      const list = await createWishlist(alice, {
        title: 'Birthday 30',
        eventDate: '2027-03-14',
      });

      const response = await http()
        .patch(`/v1/wishlists/${list.id}`)
        .set('Cookie', alice)
        .send({ description: 'Size M', eventDate: null });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: list.id,
        title: 'Birthday 30',
        description: 'Size M',
        eventDate: null,
        createdAt: list.createdAt,
      });
      // Compare as times, not as exact values: the clock is not ours.
      expect(Date.parse(response.body.updatedAt)).toBeGreaterThan(
        Date.parse(list.updatedAt),
      );
      // What was answered is what was stored.
      expect((await getWishlist(alice, list.id)).body).toEqual(response.body);
    });

    it('answers 400 for null in a required field', async () => {
      const alice = await signedInUser();
      const list = await createWishlist(alice);

      const response = await http()
        .patch(`/v1/wishlists/${list.id}`)
        .set('Cookie', alice)
        .send({ title: null });

      expectProblem(response, 400);
    });
  });

  describe('DELETE /wishlists/:id', () => {
    it('answers 204 with no body, then the list is gone', async () => {
      const alice = await signedInUser();
      const list = await createWishlist(alice);

      const response = await http()
        .delete(`/v1/wishlists/${list.id}`)
        .set('Cookie', alice);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expectProblem(await getWishlist(alice, list.id), 404);
    });
  });

  describe('another user’s list', () => {
    const calls = [
      ['GET', (cookie: string, id: string) => getWishlist(cookie, id)],
      [
        'PATCH',
        (cookie: string, id: string) =>
          http()
            .patch(`/v1/wishlists/${id}`)
            .set('Cookie', cookie)
            .send({ title: 'taken over' }),
      ],
      [
        'DELETE',
        (cookie: string, id: string) =>
          http().delete(`/v1/wishlists/${id}`).set('Cookie', cookie),
      ],
    ] as const;

    it.each(calls)(
      '%s answers the same 404 as a list that does not exist',
      async (_, call) => {
        const alice = await signedInUser();
        const bob = await signedInUser();
        const alicesList = await createWishlist(alice);

        const foreign = await call(bob, alicesList.id);
        const missing = await call(bob, MISSING_ID);

        expectProblem(foreign, 404);
        expectProblem(missing, 404);
        // Only the parts that differ per request may differ: otherwise the
        // body would tell Bob that the list exists.
        const { instance: _a, requestId: _b, ...foreignRest } = foreign.body;
        const { instance: _c, requestId: _d, ...missingRest } = missing.body;
        expect(foreignRest).toEqual(missingRest);
      },
    );

    it.each(calls.filter(([method]) => method !== 'GET'))(
      '%s leaves the owner’s list unchanged',
      async (_, call) => {
        const alice = await signedInUser();
        const bob = await signedInUser();
        const alicesList = await createWishlist(alice);

        await call(bob, alicesList.id);

        const response = await getWishlist(alice, alicesList.id);
        expect(response.status).toBe(200);
        expect(response.body).toEqual(alicesList);
      },
    );
  });

  describe('every route', () => {
    it.each([
      ['POST', '/v1/wishlists'],
      ['GET', '/v1/wishlists'],
      ['GET', `/v1/wishlists/${MISSING_ID}`],
      ['PATCH', `/v1/wishlists/${MISSING_ID}`],
      ['DELETE', `/v1/wishlists/${MISSING_ID}`],
    ])('%s %s answers 401 without a session', async (method, path) => {
      const response = await http()
        [method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete'](path)
        .send({ title: 'x' });

      expectProblem(response, 401);
    });

    it.each(['GET', 'PATCH', 'DELETE'])(
      '%s answers 400 for an id that is not a UUIDv7',
      async (method) => {
        const alice = await signedInUser();

        const response = await http()
          [method.toLowerCase() as 'get' | 'patch' | 'delete'](
            '/v1/wishlists/abc',
          )
          .set('Cookie', alice)
          .send({ title: 'x' });

        expectProblem(response, 400);
      },
    );
  });
});
