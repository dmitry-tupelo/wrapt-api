import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { createTestApp, type TestApp } from './utils/create-test-app.js';
import { expectProblem } from './utils/expect-problem.js';
import { signedInUser } from './utils/signed-in-user.js';

// A well-formed UUIDv7 that no row has: it passes ParseUUIDPipe and reaches
// the database (randomUUID() makes v4 ids, which the pipe rejects with 400).
const MISSING_ID = '01900000-0000-7000-8000-000000000000';

type GiftBody = {
  id: string;
  title: string;
  url: string | null;
  description: string | null;
  priority: number;
  quantity: number;
  price: { amount: string; currency: string } | null;
  createdAt: string;
  updatedAt: string;
};

// What this file is about: a gift is reached only through a wishlist of the
// caller, and only through the wishlist it belongs to. Field rules are covered
// by the DTO unit tests; here only what needs the database and the routing.
describe('gifts (e2e)', () => {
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

  function giftsPath(wishlistId: string, giftId?: string) {
    const base = `/v1/wishlists/${wishlistId}/gifts`;
    return giftId ? `${base}/${giftId}` : base;
  }

  async function createWishlist(cookie: string): Promise<string> {
    const response = await http()
      .post('/v1/wishlists')
      .set('Cookie', cookie)
      .send({ title: 'Birthday 30' })
      .expect(201);
    return (response.body as { id: string }).id;
  }

  async function createGift(
    cookie: string,
    wishlistId: string,
    body: object = { title: 'Headphones' },
  ): Promise<GiftBody> {
    const response = await http()
      .post(giftsPath(wishlistId))
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    return response.body as GiftBody;
  }

  function getGift(cookie: string, wishlistId: string, giftId: string) {
    return http().get(giftsPath(wishlistId, giftId)).set('Cookie', cookie);
  }

  function patchGift(
    cookie: string,
    wishlistId: string,
    giftId: string,
    body: object,
  ) {
    return http()
      .patch(giftsPath(wishlistId, giftId))
      .set('Cookie', cookie)
      .send(body);
  }

  // A fresh owner with one list: most tests start from it.
  async function ownerWithList() {
    const { cookie } = await signedInUser(app);
    const wishlistId = await createWishlist(cookie);
    return { cookie, wishlistId };
  }

  describe('POST /wishlists/:wishlistId/gifts', () => {
    it('creates a gift with defaults and no internal fields', async () => {
      const { cookie, wishlistId } = await ownerWithList();

      const response = await http()
        .post(giftsPath(wishlistId))
        .set('Cookie', cookie)
        .send({ title: '  Headphones  ' });

      expect(response.status).toBe(201);
      // toEqual, not toMatchObject: wishlistId, version and deletedAt
      // must not be in the body at all.
      expect(response.body).toEqual({
        id: expect.any(String),
        title: 'Headphones',
        url: null,
        description: null,
        priority: 2,
        quantity: 1,
        price: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('answers with the price exactly as it is stored', async () => {
      const { cookie, wishlistId } = await ownerWithList();

      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
        price: { amount: '199.9', currency: 'eur' },
      });

      expect(gift.price).toEqual({ amount: '199.90', currency: 'EUR' });
      // numeric(12,2) is read back as '199.90': the response to the write
      // must not differ from a later read.
      expect((await getGift(cookie, wishlistId, gift.id)).body).toEqual(gift);
    });

    it('answers 400 with the failing field for an invalid body', async () => {
      const { cookie, wishlistId } = await ownerWithList();

      const response = await http()
        .post(giftsPath(wishlistId))
        .set('Cookie', cookie)
        .send({ title: 'x', price: { amount: '10' } });

      expectProblem(response, 400);
      expect(response.body.errors).toHaveProperty(['price.currency']);
    });
  });

  describe('GET /wishlists/:wishlistId/gifts', () => {
    it('returns the list’s gifts by priority, newest first within one', async () => {
      const { cookie, wishlistId } = await ownerWithList();
      const low = await createGift(cookie, wishlistId, {
        title: 'low',
        priority: 1,
      });
      const olderNormal = await createGift(cookie, wishlistId, {
        title: 'older normal',
      });
      const high = await createGift(cookie, wishlistId, {
        title: 'high',
        priority: 3,
      });
      const newerNormal = await createGift(cookie, wishlistId, {
        title: 'newer normal',
      });

      const response = await http()
        .get(giftsPath(wishlistId))
        .set('Cookie', cookie);

      expect(response.status).toBe(200);
      expect(response.body.map((g: GiftBody) => g.id)).toEqual([
        high.id,
        newerNormal.id,
        olderNormal.id,
        low.id,
      ]);
    });

    it('does not mix in gifts of the owner’s other list', async () => {
      const { cookie, wishlistId } = await ownerWithList();
      const otherListId = await createWishlist(cookie);
      const gift = await createGift(cookie, wishlistId);
      await createGift(cookie, otherListId, { title: 'elsewhere' });

      const response = await http()
        .get(giftsPath(wishlistId))
        .set('Cookie', cookie);

      expect(response.body).toEqual([gift]);
    });

    it('returns an empty array for a list without gifts', async () => {
      const { cookie, wishlistId } = await ownerWithList();

      const response = await http()
        .get(giftsPath(wishlistId))
        .set('Cookie', cookie);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });
  });

  describe('GET /wishlists/:wishlistId/gifts/:giftId', () => {
    it('returns the gift', async () => {
      const { cookie, wishlistId } = await ownerWithList();
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
        url: 'https://shop.example.com/headphones',
        description: 'Black',
        price: { amount: '50', currency: 'USD' },
        priority: 3,
        quantity: 2,
      });

      const response = await getGift(cookie, wishlistId, gift.id);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(gift);
    });
  });

  describe('PATCH /wishlists/:wishlistId/gifts/:giftId', () => {
    it('changes only the fields sent and moves updatedAt', async () => {
      const { cookie, wishlistId } = await ownerWithList();
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
        description: 'Black',
        price: { amount: '50', currency: 'USD' },
      });

      const response = await patchGift(cookie, wishlistId, gift.id, {
        priority: 3,
        description: null,
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        ...gift,
        priority: 3,
        description: null,
        updatedAt: expect.any(String),
      });
      expect(Date.parse(response.body.updatedAt)).toBeGreaterThan(
        Date.parse(gift.updatedAt),
      );
      expect((await getGift(cookie, wishlistId, gift.id)).body).toEqual(
        response.body,
      );
    });

    // The three meanings of price in a PATCH body.
    describe('price', () => {
      async function giftWithPrice() {
        const { cookie, wishlistId } = await ownerWithList();
        const gift = await createGift(cookie, wishlistId, {
          title: 'Headphones',
          price: { amount: '50', currency: 'USD' },
        });
        return { cookie, wishlistId, gift };
      }

      it('keeps the price when the field is left out', async () => {
        const { cookie, wishlistId, gift } = await giftWithPrice();

        const response = await patchGift(cookie, wishlistId, gift.id, {
          title: 'Renamed',
        });

        expect(response.body.price).toEqual({
          amount: '50.00',
          currency: 'USD',
        });
      });

      it('replaces amount and currency together', async () => {
        const { cookie, wishlistId, gift } = await giftWithPrice();

        const response = await patchGift(cookie, wishlistId, gift.id, {
          price: { amount: '149.5', currency: 'EUR' },
        });

        expect(response.status).toBe(200);
        expect(response.body.price).toEqual({
          amount: '149.50',
          currency: 'EUR',
        });
        expect((await getGift(cookie, wishlistId, gift.id)).body.price).toEqual(
          response.body.price,
        );
      });

      it('clears both columns with null', async () => {
        const { cookie, wishlistId, gift } = await giftWithPrice();

        const response = await patchGift(cookie, wishlistId, gift.id, {
          price: null,
        });

        // A half-cleared price would break CHK_gifts_price_pair: a 500.
        expect(response.status).toBe(200);
        expect(response.body.price).toBeNull();
        expect(
          (await getGift(cookie, wishlistId, gift.id)).body.price,
        ).toBeNull();
      });
    });

    it('answers 400 for null in a required field', async () => {
      const { cookie, wishlistId } = await ownerWithList();
      const gift = await createGift(cookie, wishlistId);

      const response = await patchGift(cookie, wishlistId, gift.id, {
        title: null,
      });

      expectProblem(response, 400);
    });
  });

  describe('DELETE /wishlists/:wishlistId/gifts/:giftId', () => {
    it('answers 204, then the gift is gone from every route', async () => {
      const { cookie, wishlistId } = await ownerWithList();
      const gift = await createGift(cookie, wishlistId);

      const response = await http()
        .delete(giftsPath(wishlistId, gift.id))
        .set('Cookie', cookie);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expectProblem(await getGift(cookie, wishlistId, gift.id), 404);
      expectProblem(
        await patchGift(cookie, wishlistId, gift.id, { title: 'x' }),
        404,
      );
      expectProblem(
        await http()
          .delete(giftsPath(wishlistId, gift.id))
          .set('Cookie', cookie),
        404,
      );
      const list = await http()
        .get(giftsPath(wishlistId))
        .set('Cookie', cookie);
      expect(list.body).toEqual([]);
    });

    it('keeps the row with deleted_at set (soft delete)', async () => {
      const { cookie, wishlistId } = await ownerWithList();
      const gift = await createGift(cookie, wishlistId);

      await http()
        .delete(giftsPath(wishlistId, gift.id))
        .set('Cookie', cookie)
        .expect(204);

      const rows: { deleted_at: Date | null }[] = await app
        .get(DataSource)
        .query('SELECT deleted_at FROM gifts WHERE id = $1', [gift.id]);
      expect(rows).toHaveLength(1);
      expect(rows[0].deleted_at).toBeInstanceOf(Date);
    });
  });

  it('deleting a wishlist removes its gifts', async () => {
    const { cookie, wishlistId } = await ownerWithList();
    const gift = await createGift(cookie, wishlistId);

    await http()
      .delete(`/v1/wishlists/${wishlistId}`)
      .set('Cookie', cookie)
      .expect(204);

    const rows: unknown[] = await app
      .get(DataSource)
      .query('SELECT 1 FROM gifts WHERE id = $1', [gift.id]);
    expect(rows).toHaveLength(0);
  });

  // Every route, called by someone who must not reach the gift.
  const calls = [
    [
      'POST',
      (c: string, w: string) =>
        http().post(giftsPath(w)).set('Cookie', c).send({ title: 'x' }),
    ],
    [
      'GET list',
      (c: string, w: string) => http().get(giftsPath(w)).set('Cookie', c),
    ],
    ['GET', (c: string, w: string, g: string) => getGift(c, w, g)],
    [
      'PATCH',
      (c: string, w: string, g: string) =>
        patchGift(c, w, g, { title: 'taken over' }),
    ],
    [
      'DELETE',
      (c: string, w: string, g: string) =>
        http().delete(giftsPath(w, g)).set('Cookie', c),
    ],
  ] as const;

  // Only the parts that differ per request may differ: otherwise the body
  // would tell the caller that the wishlist or the gift exists.
  function withoutRequestParts(body: Record<string, unknown>) {
    const { instance: _instance, requestId: _requestId, ...rest } = body;
    return rest;
  }

  describe('another user’s wishlist', () => {
    it.each(calls)(
      '%s answers the same 404 as a wishlist that does not exist',
      async (_, call) => {
        const alice = await ownerWithList();
        const gift = await createGift(alice.cookie, alice.wishlistId);
        const { cookie: bob } = await signedInUser(app);

        const foreign = await call(bob, alice.wishlistId, gift.id);
        const missing = await call(bob, MISSING_ID, gift.id);

        expectProblem(foreign, 404);
        expectProblem(missing, 404);
        expect(withoutRequestParts(foreign.body)).toEqual(
          withoutRequestParts(missing.body),
        );
      },
    );

    it('leaves the owner’s gifts unchanged', async () => {
      const alice = await ownerWithList();
      const gift = await createGift(alice.cookie, alice.wishlistId);
      const { cookie: bob } = await signedInUser(app);

      for (const [, call] of calls) {
        await call(bob, alice.wishlistId, gift.id);
      }

      const response = await http()
        .get(giftsPath(alice.wishlistId))
        .set('Cookie', alice.cookie);
      expect(response.body).toEqual([gift]);
    });
  });

  // The gift id is looked up together with the wishlist id: a gift cannot be
  // reached through a list it does not belong to, even a list of the caller.
  describe('a gift through a list it does not belong to', () => {
    const giftCalls = calls.filter(([method]) =>
      ['GET', 'PATCH', 'DELETE'].includes(method),
    );

    it.each(giftCalls)(
      '%s through the caller’s own list answers the same 404 as a missing gift',
      async (_, call) => {
        const alice = await ownerWithList();
        const alicesGift = await createGift(alice.cookie, alice.wishlistId);
        const bob = await ownerWithList();

        const foreign = await call(bob.cookie, bob.wishlistId, alicesGift.id);
        const missing = await call(bob.cookie, bob.wishlistId, MISSING_ID);

        expectProblem(foreign, 404);
        expectProblem(missing, 404);
        expect(withoutRequestParts(foreign.body)).toEqual(
          withoutRequestParts(missing.body),
        );
        expect(
          (await getGift(alice.cookie, alice.wishlistId, alicesGift.id)).body,
        ).toEqual(alicesGift);
      },
    );

    it.each(giftCalls)(
      '%s through the owner’s other list answers 404',
      async (_, call) => {
        const { cookie, wishlistId } = await ownerWithList();
        const otherListId = await createWishlist(cookie);
        const gift = await createGift(cookie, wishlistId);

        expectProblem(await call(cookie, otherListId, gift.id), 404);
        expect((await getGift(cookie, wishlistId, gift.id)).body).toEqual(gift);
      },
    );
  });

  describe('every route', () => {
    it.each(calls)('%s answers 401 without a session', async (_, call) => {
      // An empty cookie header: no session.
      const response = await call('', MISSING_ID, MISSING_ID);

      expectProblem(response, 401);
    });

    it.each(calls)(
      '%s answers 400 for a wishlist id that is not a UUIDv7',
      async (_, call) => {
        const { cookie } = await signedInUser(app);

        expectProblem(await call(cookie, 'abc', MISSING_ID), 400);
      },
    );

    it.each(
      calls.filter(([method]) => ['GET', 'PATCH', 'DELETE'].includes(method)),
    )('%s answers 400 for a gift id that is not a UUIDv7', async (_, call) => {
      const { cookie, wishlistId } = await ownerWithList();

      expectProblem(await call(cookie, wishlistId, 'abc'), 400);
    });
  });
});
