import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { SHARE_TOKEN_PATTERN } from '../src/wishlists/share-token.js';
import { createTestApp, type TestApp } from './utils/create-test-app.js';
import { expectProblem } from './utils/expect-problem.js';
import { signedInUser } from './utils/signed-in-user.js';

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
  shareToken: string | null;
  createdAt: string;
  updatedAt: string;
};

// Owner isolation is what this file is about: every wishlist route must treat
// another user's list exactly like a list that does not exist. Field rules are
// covered by the DTO unit tests and are not repeated here.
describe('wishlists (e2e)', () => {
  let testApp: TestApp;
  let app: INestApplication<App>;

  beforeAll(async () => {
    testApp = await createTestApp();
    app = testApp.app;
  });

  afterAll(async () => {
    await testApp?.close();
  });

  function http() {
    return request(app.getHttpServer());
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
      const { cookie: alice } = await signedInUser(app);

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
        shareToken: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('answers 400 for an owner id in the body', async () => {
      const { cookie: alice } = await signedInUser(app);
      const { cookie: bob } = await signedInUser(app);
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
      const { cookie: alice } = await signedInUser(app);
      const { cookie: bob } = await signedInUser(app);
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
      const { cookie: carol } = await signedInUser(app);

      const response = await http().get('/v1/wishlists').set('Cookie', carol);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });
  });

  describe('GET /wishlists/:id', () => {
    it('returns the caller’s list', async () => {
      const { cookie: alice } = await signedInUser(app);
      const list = await createWishlist(alice);

      const response = await getWishlist(alice, list.id);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(list);
    });
  });

  describe('PATCH /wishlists/:id', () => {
    it('changes only the fields sent and moves updatedAt', async () => {
      const { cookie: alice } = await signedInUser(app);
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
      const { cookie: alice } = await signedInUser(app);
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
      const { cookie: alice } = await signedInUser(app);
      const list = await createWishlist(alice);

      const response = await http()
        .delete(`/v1/wishlists/${list.id}`)
        .set('Cookie', alice);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expectProblem(await getWishlist(alice, list.id), 404);
    });
  });

  describe('share link', () => {
    function rotateShareLink(cookie: string, id: string) {
      return http()
        .post(`/v1/wishlists/${id}/share-link`)
        .set('Cookie', cookie);
    }

    function revokeShareLink(cookie: string, id: string) {
      return http()
        .delete(`/v1/wishlists/${id}/share-link`)
        .set('Cookie', cookie);
    }

    it('POST answers 200 with the list and a new token, and stores it', async () => {
      const { cookie: alice } = await signedInUser(app);
      const list = await createWishlist(alice);

      const response = await rotateShareLink(alice, list.id);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: list.id,
        title: list.title,
        shareToken: expect.stringMatching(SHARE_TOKEN_PATTERN),
      });
      expect((await getWishlist(alice, list.id)).body.shareToken).toBe(
        response.body.shareToken,
      );
    });

    it('POST again replaces the token', async () => {
      const { cookie: alice } = await signedInUser(app);
      const list = await createWishlist(alice);

      const first = await rotateShareLink(alice, list.id).expect(200);
      const second = await rotateShareLink(alice, list.id).expect(200);

      expect(second.body.shareToken).not.toBe(first.body.shareToken);
      expect((await getWishlist(alice, list.id)).body.shareToken).toBe(
        second.body.shareToken,
      );
    });

    it('gives every list its own token', async () => {
      const { cookie: alice } = await signedInUser(app);
      const first = await createWishlist(alice);
      const second = await createWishlist(alice);

      const a = await rotateShareLink(alice, first.id).expect(200);
      const b = await rotateShareLink(alice, second.id).expect(200);

      expect(a.body.shareToken).not.toBe(b.body.shareToken);
    });

    it('DELETE answers 204 with no body, then the list has no token', async () => {
      const { cookie: alice } = await signedInUser(app);
      const list = await createWishlist(alice);
      await rotateShareLink(alice, list.id).expect(200);

      const response = await revokeShareLink(alice, list.id);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect((await getWishlist(alice, list.id)).body.shareToken).toBeNull();
    });

    it('DELETE answers 204 for a list that has no link', async () => {
      const { cookie: alice } = await signedInUser(app);
      const list = await createWishlist(alice);

      const response = await revokeShareLink(alice, list.id);

      expect(response.status).toBe(204);
      expect((await getWishlist(alice, list.id)).body.shareToken).toBeNull();
    });

    it('another user can neither replace nor revoke the owner’s link', async () => {
      const { cookie: alice } = await signedInUser(app);
      const { cookie: bob } = await signedInUser(app);
      const list = await createWishlist(alice);
      const { body: shared } = await rotateShareLink(alice, list.id).expect(
        200,
      );

      expectProblem(await rotateShareLink(bob, list.id), 404);
      expectProblem(await revokeShareLink(bob, list.id), 404);

      expect((await getWishlist(alice, list.id)).body.shareToken).toBe(
        shared.shareToken,
      );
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
      [
        'POST share-link',
        (cookie: string, id: string) =>
          http().post(`/v1/wishlists/${id}/share-link`).set('Cookie', cookie),
      ],
      [
        'DELETE share-link',
        (cookie: string, id: string) =>
          http().delete(`/v1/wishlists/${id}/share-link`).set('Cookie', cookie),
      ],
    ] as const;

    it.each(calls)(
      '%s answers the same 404 as a list that does not exist',
      async (_, call) => {
        const { cookie: alice } = await signedInUser(app);
        const { cookie: bob } = await signedInUser(app);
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
        const { cookie: alice } = await signedInUser(app);
        const { cookie: bob } = await signedInUser(app);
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
      ['POST', `/v1/wishlists/${MISSING_ID}/share-link`],
      ['DELETE', `/v1/wishlists/${MISSING_ID}/share-link`],
    ])('%s %s answers 401 without a session', async (method, path) => {
      const response = await http()
        [method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete'](path)
        .send({ title: 'x' });

      expectProblem(response, 401);
    });

    it.each([
      ['GET', '/v1/wishlists/abc'],
      ['PATCH', '/v1/wishlists/abc'],
      ['DELETE', '/v1/wishlists/abc'],
      ['POST', '/v1/wishlists/abc/share-link'],
      ['DELETE', '/v1/wishlists/abc/share-link'],
    ])(
      '%s %s answers 400 for an id that is not a UUIDv7',
      async (method, path) => {
        const { cookie: alice } = await signedInUser(app);

        const response = await http()
          [method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete'](path)
          .set('Cookie', alice)
          .send({ title: 'x' });

        expectProblem(response, 400);
      },
    );
  });
});
