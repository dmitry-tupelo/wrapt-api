import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { generateShareToken } from '../src/wishlists/share-token.js';
import { createTestApp, type TestApp } from './utils/create-test-app.js';
import { expectProblem } from './utils/expect-problem.js';
import { signedInUser } from './utils/signed-in-user.js';

type Visibility = 'private' | 'link' | 'public';

// What this file is about: a signed-in friend reserves a gift through the
// list's share link and can take the reservation back. The link decides
// access, quantity caps the reservations, and the owner never reserves.
// Most tests send requests one by one, which cannot show whether the gift row
// is locked: the 'concurrent reservations' block sends them at once.
describe('reservations (e2e)', () => {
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

  function reserve(token: string, giftId: string, cookie?: string) {
    const req = http().post(`/v1/shared/${token}/gifts/${giftId}/reservations`);
    return cookie ? req.set('Cookie', cookie) : req;
  }

  function cancel(id: string, cookie?: string) {
    const req = http().delete(`/v1/reservations/${id}`);
    return cookie ? req.set('Cookie', cookie) : req;
  }

  async function createWishlist(
    cookie: string,
    visibility: Visibility,
  ): Promise<string> {
    const response = await http()
      .post('/v1/wishlists')
      .set('Cookie', cookie)
      .send({ title: 'Birthday 30', visibility })
      .expect(201);
    return (response.body as { id: string }).id;
  }

  async function createGift(
    cookie: string,
    wishlistId: string,
    body: object = { title: 'Headphones' },
  ): Promise<string> {
    const response = await http()
      .post(`/v1/wishlists/${wishlistId}/gifts`)
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    return (response.body as { id: string }).id;
  }

  async function rotateShareLink(
    cookie: string,
    wishlistId: string,
  ): Promise<string> {
    const response = await http()
      .post(`/v1/wishlists/${wishlistId}/share-link`)
      .set('Cookie', cookie)
      .expect(200);
    return (response.body as { shareToken: string }).shareToken;
  }

  // An owner with one shared list holding one gift: most tests start from it.
  async function sharedGift(
    options: { visibility?: Visibility; quantity?: number } = {},
  ) {
    const owner = await signedInUser(app);
    const wishlistId = await createWishlist(
      owner.cookie,
      options.visibility ?? 'link',
    );
    const giftId = await createGift(owner.cookie, wishlistId, {
      title: 'Headphones',
      quantity: options.quantity ?? 1,
    });
    const token = await rotateShareLink(owner.cookie, wishlistId);
    return { owner, wishlistId, giftId, token };
  }

  async function reservationId(
    token: string,
    giftId: string,
    cookie: string,
  ): Promise<string> {
    const response = await reserve(token, giftId, cookie).expect(201);
    return (response.body as { id: string }).id;
  }

  describe('POST /v1/shared/:token/gifts/:giftId/reservations', () => {
    it('reserves a gift for a signed-in friend', async () => {
      const { giftId, token } = await sharedGift();
      const friend = await signedInUser(app);

      const response = await reserve(token, giftId, friend.cookie);

      expect(response.status).toBe(201);
      // toEqual: who reserved is not part of the answer
      expect(response.body).toEqual({
        id: expect.any(String),
        giftId,
        createdAt: expect.any(String),
      });
    });

    it('requires a session', async () => {
      const { giftId, token } = await sharedGift();

      expectProblem(await reserve(token, giftId), 401);
    });

    it('refuses the owner of the list', async () => {
      const { owner, giftId, token } = await sharedGift();

      const response = await reserve(token, giftId, owner.cookie);

      expectProblem(response, 403);
      expect(response.body.code).toBe('own_gift');
    });

    describe('answers 404 when the link gives no right to reserve', () => {
      it('for a token that opens nothing', async () => {
        const { giftId } = await sharedGift();
        const friend = await signedInUser(app);

        expectProblem(
          await reserve(generateShareToken(), giftId, friend.cookie),
          404,
        );
      });

      it.each(['private', 'public'] as const)(
        'for a %s list, even with a live token',
        async (visibility) => {
          const { giftId, token } = await sharedGift({ visibility });
          const friend = await signedInUser(app);

          expectProblem(await reserve(token, giftId, friend.cookie), 404);
        },
      );

      it('for a revoked link', async () => {
        const { owner, wishlistId, giftId, token } = await sharedGift();
        const friend = await signedInUser(app);
        await http()
          .delete(`/v1/wishlists/${wishlistId}/share-link`)
          .set('Cookie', owner.cookie)
          .expect(204);

        expectProblem(await reserve(token, giftId, friend.cookie), 404);
      });

      it('for a gift from another list, even of the same owner', async () => {
        const { owner, token } = await sharedGift();
        const otherListId = await createWishlist(owner.cookie, 'link');
        const otherGiftId = await createGift(owner.cookie, otherListId);
        const friend = await signedInUser(app);

        expectProblem(await reserve(token, otherGiftId, friend.cookie), 404);
      });

      it('for a deleted gift', async () => {
        const { owner, wishlistId, giftId, token } = await sharedGift();
        const friend = await signedInUser(app);
        await http()
          .delete(`/v1/wishlists/${wishlistId}/gifts/${giftId}`)
          .set('Cookie', owner.cookie)
          .expect(204);

        expectProblem(await reserve(token, giftId, friend.cookie), 404);
      });
    });

    it('takes as many reservations as the quantity, from different people', async () => {
      const { giftId, token } = await sharedGift({ quantity: 2 });
      const [first, second, third] = await Promise.all([
        signedInUser(app),
        signedInUser(app),
        signedInUser(app),
      ]);

      await reserve(token, giftId, first.cookie).expect(201);
      await reserve(token, giftId, second.cookie).expect(201);
      const response = await reserve(token, giftId, third.cookie);

      expectProblem(response, 409);
      expect(response.body.code).toBe('gift_fully_reserved');
    });

    it('refuses a second reservation by the same person while pieces are left', async () => {
      const { giftId, token } = await sharedGift({ quantity: 2 });
      const friend = await signedInUser(app);
      await reserve(token, giftId, friend.cookie).expect(201);

      const response = await reserve(token, giftId, friend.cookie);

      // One piece is still free: the unique (gift, user) pair answers, not the count
      expectProblem(response, 409);
      expect(response.body.code).toBe('already_reserved');
    });

    it('rejects a malformed token or gift id before any lookup', async () => {
      const { giftId, token } = await sharedGift();
      const friend = await signedInUser(app);

      expectProblem(await reserve('not-a-token', giftId, friend.cookie), 400);
      expectProblem(await reserve(token, 'not-a-uuid', friend.cookie), 400);
    });
  });

  // Without the row lock on the gift, requests that arrive together all count
  // the same free pieces and all insert. Each friend is a different person, so
  // the unique (gift, user) pair cannot stop them: only the count can.
  describe('concurrent reservations', () => {
    async function signedInFriends(count: number) {
      // Signed in up front: sign-in inside the race would spread the
      // reservations out in time and hide it
      return Promise.all(
        Array.from({ length: count }, () => signedInUser(app)),
      );
    }

    async function reserveAtOnce(
      token: string,
      giftId: string,
      cookies: string[],
    ) {
      // Promise.all starts every request before awaiting any of them
      return Promise.all(
        cookies.map(async (cookie) => {
          const response = await reserve(token, giftId, cookie);
          return { status: response.status, code: response.body.code };
        }),
      );
    }

    async function reservationsInDatabase(giftId: string): Promise<number> {
      // The responses are not enough: an extra row may land even if the API
      // answers as expected
      const [{ count }] = await app
        .get(DataSource)
        .query<{ count: string }[]>(
          'SELECT count(*) FROM reservations WHERE gift_id = $1',
          [giftId],
        );
      return Number(count);
    }

    it.each([
      { quantity: 1, friends: 10 },
      { quantity: 3, friends: 10 },
    ])(
      'gives $quantity of $friends simultaneous requests a reservation',
      async ({ quantity, friends }) => {
        const { giftId, token } = await sharedGift({ quantity });
        const cookies = (await signedInFriends(friends)).map((f) => f.cookie);

        const results = await reserveAtOnce(token, giftId, cookies);

        // Which requests win is random: count the outcomes, not their order
        const reserved = results.filter((r) => r.status === 201);
        const refused = results.filter(
          (r) => r.status === 409 && r.code === 'gift_fully_reserved',
        );
        expect(reserved).toHaveLength(quantity);
        expect(refused).toHaveLength(friends - quantity);
        expect(await reservationsInDatabase(giftId)).toBe(quantity);
      },
    );
  });

  describe('GET /v1/reservations', () => {
    function myReservations(cookie?: string) {
      const req = http().get('/v1/reservations');
      return cookie ? req.set('Cookie', cookie) : req;
    }

    it('lists your reservations with the gift and its list', async () => {
      const owner = await signedInUser(app);
      const wishlist = await http()
        .post('/v1/wishlists')
        .set('Cookie', owner.cookie)
        .send({
          title: 'Birthday 30',
          visibility: 'link',
          occasion: 'birthday',
          eventDate: '2027-03-14',
        })
        .expect(201);
      const wishlistId = (wishlist.body as { id: string }).id;
      const giftId = await createGift(owner.cookie, wishlistId, {
        title: 'Headphones',
        url: 'https://shop.example/headphones',
        description: 'Over-ear, black',
        price: { amount: '199.90', currency: 'EUR' },
        quantity: 2,
      });
      const token = await rotateShareLink(owner.cookie, wishlistId);
      const friend = await signedInUser(app);
      const id = await reservationId(token, giftId, friend.cookie);

      const response = await myReservations(friend.cookie).expect(200);

      // toEqual: fields outside the white list (description, priority,
      // shareToken, visibility) must not leak into the answer
      expect(response.body).toEqual([
        {
          id,
          createdAt: expect.any(String),
          gift: {
            id: giftId,
            title: 'Headphones',
            url: 'https://shop.example/headphones',
            price: { amount: '199.90', currency: 'EUR' },
            quantity: 2,
          },
          wishlist: {
            id: wishlistId,
            title: 'Birthday 30',
            occasion: 'birthday',
            eventDate: '2027-03-14',
          },
        },
      ]);
    });

    it('shows only your own reservations', async () => {
      const first = await sharedGift();
      const second = await sharedGift();
      const friend = await signedInUser(app);
      const another = await signedInUser(app);
      const stranger = await signedInUser(app);
      const mine = await reservationId(
        first.token,
        first.giftId,
        friend.cookie,
      );
      await reservationId(second.token, second.giftId, another.cookie);

      const friendList = await myReservations(friend.cookie).expect(200);
      const strangerList = await myReservations(stranger.cookie).expect(200);

      expect((friendList.body as { id: string }[]).map((r) => r.id)).toEqual([
        mine,
      ]);
      expect(strangerList.body).toEqual([]);
    });

    it('puts the newest reservation first', async () => {
      const first = await sharedGift();
      const second = await sharedGift();
      const friend = await signedInUser(app);
      const older = await reservationId(
        first.token,
        first.giftId,
        friend.cookie,
      );
      const newer = await reservationId(
        second.token,
        second.giftId,
        friend.cookie,
      );

      const response = await myReservations(friend.cookie).expect(200);

      expect((response.body as { id: string }[]).map((r) => r.id)).toEqual([
        newer,
        older,
      ]);
    });

    it('hides a reservation whose gift the owner deleted', async () => {
      const { owner, wishlistId, giftId, token } = await sharedGift();
      const kept = await createGift(owner.cookie, wishlistId, {
        title: 'Book',
      });
      const friend = await signedInUser(app);
      await reservationId(token, giftId, friend.cookie);
      const keptReservation = await reservationId(token, kept, friend.cookie);
      await http()
        .delete(`/v1/wishlists/${wishlistId}/gifts/${giftId}`)
        .set('Cookie', owner.cookie)
        .expect(204);

      const response = await myReservations(friend.cookie).expect(200);

      expect((response.body as { id: string }[]).map((r) => r.id)).toEqual([
        keptReservation,
      ]);
    });

    it('keeps a reservation after the owner resets the link, without the new link', async () => {
      const { owner, wishlistId, giftId, token } = await sharedGift();
      const friend = await signedInUser(app);
      const id = await reservationId(token, giftId, friend.cookie);
      const newToken = await rotateShareLink(owner.cookie, wishlistId);

      const response = await myReservations(friend.cookie).expect(200);

      expect((response.body as { id: string }[]).map((r) => r.id)).toEqual([
        id,
      ]);
      // The link is a key: the reservation must not hand out the new one
      expect(JSON.stringify(response.body)).not.toContain(newToken);
    });

    it('requires a session', async () => {
      expectProblem(await myReservations(), 401);
    });
  });

  describe('DELETE /v1/reservations/:id', () => {
    it('cancels a reservation and frees the piece', async () => {
      const { giftId, token } = await sharedGift();
      const friend = await signedInUser(app);
      const another = await signedInUser(app);
      const id = await reservationId(token, giftId, friend.cookie);

      await cancel(id, friend.cookie).expect(204);

      // The only piece is free again
      await reserve(token, giftId, another.cookie).expect(201);
    });

    it('answers 404 for a reservation of someone else, and keeps it', async () => {
      const { giftId, token } = await sharedGift();
      const friend = await signedInUser(app);
      const stranger = await signedInUser(app);
      const id = await reservationId(token, giftId, friend.cookie);

      expectProblem(await cancel(id, stranger.cookie), 404);

      // Still there: the owner of the reservation can cancel it
      await cancel(id, friend.cookie).expect(204);
    });

    it('answers 404 the second time', async () => {
      const { giftId, token } = await sharedGift();
      const friend = await signedInUser(app);
      const id = await reservationId(token, giftId, friend.cookie);
      await cancel(id, friend.cookie).expect(204);

      expectProblem(await cancel(id, friend.cookie), 404);
    });

    it('works after the owner revokes the link', async () => {
      const { owner, wishlistId, giftId, token } = await sharedGift();
      const friend = await signedInUser(app);
      const id = await reservationId(token, giftId, friend.cookie);
      await http()
        .delete(`/v1/wishlists/${wishlistId}/share-link`)
        .set('Cookie', owner.cookie)
        .expect(204);

      await cancel(id, friend.cookie).expect(204);
    });

    it('requires a session', async () => {
      const { giftId, token } = await sharedGift();
      const friend = await signedInUser(app);
      const id = await reservationId(token, giftId, friend.cookie);

      expectProblem(await cancel(id), 401);
    });

    it('rejects a malformed id', async () => {
      const friend = await signedInUser(app);

      expectProblem(await cancel('not-a-uuid', friend.cookie), 400);
    });
  });
});
