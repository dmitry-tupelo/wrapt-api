import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { generateShareToken } from '../src/wishlists/share-token.js';
import { createTestApp, type TestApp } from './utils/create-test-app.js';
import { expectProblem } from './utils/expect-problem.js';
import { SESSION_COOKIE, signedInUser } from './utils/signed-in-user.js';

type Visibility = 'private' | 'link' | 'public';

// What this file is about: a guest without a session opens a list by its share
// token, sees only what a guest may see, and gets the same 404 as for a list
// that does not exist whenever the link no longer grants access. A signed-in
// friend opens the same route and also sees which reservations are theirs.
describe('shared wishlists (e2e)', () => {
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

  // No Cookie header: the request is made as a guest.
  function openShared(token: string) {
    return http().get(`/v1/shared/${token}`);
  }

  function openSharedAs(cookie: string, token: string) {
    return http().get(`/v1/shared/${token}`).set('Cookie', cookie);
  }

  async function createWishlist(
    cookie: string,
    body: object = { title: 'Birthday 30', visibility: 'link' },
  ): Promise<string> {
    const response = await http()
      .post('/v1/wishlists')
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    return (response.body as { id: string }).id;
  }

  async function createGift(
    cookie: string,
    wishlistId: string,
    body: object,
  ): Promise<{ id: string; title: string }> {
    const response = await http()
      .post(`/v1/wishlists/${wishlistId}/gifts`)
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    return response.body as { id: string; title: string };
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

  function setVisibility(
    cookie: string,
    wishlistId: string,
    visibility: Visibility,
  ) {
    return http()
      .patch(`/v1/wishlists/${wishlistId}`)
      .set('Cookie', cookie)
      .send({ visibility })
      .expect(200);
  }

  // A fresh owner with one shared list: most tests start from it.
  async function sharedList(visibility: Visibility = 'link') {
    const { cookie } = await signedInUser(app);
    const wishlistId = await createWishlist(cookie, {
      title: 'Birthday 30',
      visibility,
    });
    const token = await rotateShareLink(cookie, wishlistId);
    return { cookie, wishlistId, token };
  }

  function reserve(cookie: string, token: string, giftId: string) {
    return http()
      .post(`/v1/shared/${token}/gifts/${giftId}/reservations`)
      .set('Cookie', cookie)
      .expect(201)
      .then((response) => response.body as { id: string; createdAt: string });
  }

  // A new friend signs in and reserves one unit of the gift.
  async function reserveAsFriend(token: string, giftId: string) {
    const friend = await signedInUser(app);
    await reserve(friend.cookie, token, giftId);
  }

  // Gift title -> myReservation, as the given caller sees the list.
  async function myReservations(
    token: string,
    cookie?: string,
  ): Promise<Record<string, unknown>> {
    const response = cookie
      ? await openSharedAs(cookie, token)
      : await openShared(token);
    expect(response.status).toBe(200);
    const gifts = response.body.gifts as {
      title: string;
      myReservation: unknown;
    }[];
    return Object.fromEntries(gifts.map((g) => [g.title, g.myReservation]));
  }

  async function availableQuantities(
    token: string,
  ): Promise<Record<string, number | null>> {
    const { body } = await openShared(token).expect(200);
    const gifts = body.gifts as {
      title: string;
      availableQuantity: number | null;
    }[];
    return Object.fromEntries(gifts.map((g) => [g.title, g.availableQuantity]));
  }

  describe('GET /v1/shared/:token', () => {
    it('shows a guest the list and its gifts, without internal fields', async () => {
      const { cookie } = await signedInUser(app);
      const wishlistId = await createWishlist(cookie, {
        title: 'Birthday 30',
        description: 'No socks, please',
        occasion: 'birthday',
        eventDate: '2027-03-14',
        visibility: 'link',
      });
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
        url: 'https://shop.example/headphones',
        price: { amount: '199.9', currency: 'EUR' },
      });
      const token = await rotateShareLink(cookie, wishlistId);

      const response = await openShared(token);

      expect(response.status).toBe(200);
      // toEqual, not toMatchObject: id, ownerId, shareToken, visibility and
      // the dates of the list must not be in the body at all.
      expect(response.body).toEqual({
        title: 'Birthday 30',
        description: 'No socks, please',
        occasion: 'birthday',
        eventDate: '2027-03-14',
        gifts: [
          {
            id: gift.id,
            title: 'Headphones',
            url: 'https://shop.example/headphones',
            description: null,
            priority: 2,
            quantity: 1,
            price: { amount: '199.90', currency: 'EUR' },
            createdAt: expect.any(String),
            updatedAt: expect.any(String),
            availableQuantity: 1,
            myReservation: null,
          },
        ],
      });
    });

    it('opens a public list by its link too', async () => {
      const { token } = await sharedList('public');

      const response = await openShared(token);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ title: 'Birthday 30', gifts: [] });
    });

    it('orders gifts as the owner sees them: priority first, then newest', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      await createGift(cookie, wishlistId, { title: 'low', priority: 1 });
      await createGift(cookie, wishlistId, { title: 'high', priority: 3 });
      await createGift(cookie, wishlistId, { title: 'medium, older' });
      await createGift(cookie, wishlistId, { title: 'medium, newer' });

      const { body } = await openShared(token).expect(200);
      const { body: ownerView } = await http()
        .get(`/v1/wishlists/${wishlistId}/gifts`)
        .set('Cookie', cookie)
        .expect(200);

      const titles = (gifts: { title: string }[]) => gifts.map((g) => g.title);
      expect(titles(body.gifts)).toEqual([
        'high',
        'medium, newer',
        'medium, older',
        'low',
      ]);
      expect(titles(body.gifts)).toEqual(titles(ownerView));
    });

    it('hides deleted gifts', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      await createGift(cookie, wishlistId, { title: 'kept' });
      const removed = await createGift(cookie, wishlistId, {
        title: 'removed',
      });
      await http()
        .delete(`/v1/wishlists/${wishlistId}/gifts/${removed.id}`)
        .set('Cookie', cookie)
        .expect(204);

      const { body } = await openShared(token).expect(200);

      expect(body.gifts.map((g: { title: string }) => g.title)).toEqual([
        'kept',
      ]);
    });

    it('shows only the gifts of the shared list', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      const otherList = await createWishlist(cookie);
      await createGift(cookie, wishlistId, { title: 'shared' });
      await createGift(cookie, otherList, { title: 'not shared' });

      const { body } = await openShared(token).expect(200);

      expect(body.gifts.map((g: { title: string }) => g.title)).toEqual([
        'shared',
      ]);
    });

    it('answers 404 for a private list, even with a live token', async () => {
      // The link is created while the list is already private: switching
      // visibility would reset the token, and the 404 would then come from
      // the token lookup, not from the visibility check.
      const { token } = await sharedList('private');

      expectProblem(await openShared(token), 404);
    });

    it('answers 404 once the link is revoked', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      await http()
        .delete(`/v1/wishlists/${wishlistId}/share-link`)
        .set('Cookie', cookie)
        .expect(204);

      expectProblem(await openShared(token), 404);
    });

    it('answers 404 for the old token once the link is replaced', async () => {
      const { cookie, wishlistId, token: oldToken } = await sharedList();
      const newToken = await rotateShareLink(cookie, wishlistId);

      expectProblem(await openShared(oldToken), 404);
      await openShared(newToken).expect(200);
    });

    it('answers 404 for a well-formed token no list has', async () => {
      expectProblem(await openShared(generateShareToken()), 404);
    });

    it.each([
      ['too short', 'abc'],
      [
        'a character outside base64url',
        `${generateShareToken().slice(0, 21)}!`,
      ],
      ['a UUID', '01900000-0000-7000-8000-000000000000'],
    ])('answers 400 for a malformed token: %s', async (_case, token) => {
      expectProblem(await openShared(encodeURIComponent(token)), 400);
    });
  });

  // The guest sees how many units are still free, never who reserved them.
  describe('GET /v1/shared/:token, available quantity', () => {
    it('counts the reservations of each gift separately', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      const headphones = await createGift(cookie, wishlistId, {
        title: 'Headphones',
        quantity: 3,
      });
      const mugs = await createGift(cookie, wishlistId, {
        title: 'Mug',
        quantity: 2,
      });
      await createGift(cookie, wishlistId, { title: 'Book', quantity: 2 });
      await reserveAsFriend(token, headphones.id);
      await reserveAsFriend(token, headphones.id);
      await reserveAsFriend(token, mugs.id);

      expect(await availableQuantities(token)).toEqual({
        Headphones: 1,
        Mug: 1,
        Book: 2,
      });
    });

    it('does not count reservations of a gift in another list', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      await createGift(cookie, wishlistId, { title: 'Headphones' });
      const otherList = await createWishlist(cookie);
      const otherToken = await rotateShareLink(cookie, otherList);
      const otherGift = await createGift(cookie, otherList, {
        title: 'Headphones',
      });
      await reserveAsFriend(otherToken, otherGift.id);

      expect(await availableQuantities(token)).toEqual({ Headphones: 1 });
    });

    it('shows 0, not a negative number, when the owner lowered the quantity below the reservations', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
        quantity: 2,
      });
      await reserveAsFriend(token, gift.id);
      await reserveAsFriend(token, gift.id);
      await http()
        .patch(`/v1/wishlists/${wishlistId}/gifts/${gift.id}`)
        .set('Cookie', cookie)
        .send({ quantity: 1 })
        .expect(200);

      expect(await availableQuantities(token)).toEqual({ Headphones: 0 });
    });

    it('shows null for a public list, even with reservations left from when it was shared by link', async () => {
      const { cookie, wishlistId, token } = await sharedList('link');
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
      });
      await reserveAsFriend(token, gift.id);
      // Switching visibility resets the link, so a new one is created.
      await setVisibility(cookie, wishlistId, 'public');
      const publicToken = await rotateShareLink(cookie, wishlistId);

      expect(await availableQuantities(publicToken)).toEqual({
        Headphones: null,
      });
    });
  });

  // The route stays open to guests; a session only adds the caller's own
  // reservation, so a friend can cancel it from the list page.
  describe('GET /v1/shared/:token, my reservation', () => {
    it('shows a signed-in friend their own reservation, and its id cancels it', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      await createGift(cookie, wishlistId, { title: 'Headphones' });
      const book = await createGift(cookie, wishlistId, { title: 'Book' });
      const friend = await signedInUser(app);
      const reservation = await reserve(friend.cookie, token, book.id);

      expect(await myReservations(token, friend.cookie)).toEqual({
        Headphones: null,
        Book: { id: reservation.id, createdAt: reservation.createdAt },
      });

      await http()
        .delete(`/v1/reservations/${reservation.id}`)
        .set('Cookie', friend.cookie)
        .expect(204);
      expect(await myReservations(token, friend.cookie)).toEqual({
        Headphones: null,
        Book: null,
      });
    });

    it("does not show another friend's reservation as mine, but counts it", async () => {
      const { cookie, wishlistId, token } = await sharedList();
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
        quantity: 2,
      });
      await reserveAsFriend(token, gift.id);
      const friend = await signedInUser(app);

      const { body } = await openSharedAs(friend.cookie, token).expect(200);

      expect(body.gifts).toMatchObject([
        { title: 'Headphones', availableQuantity: 1, myReservation: null },
      ]);
    });

    it('shows a guest null, even on a reserved gift', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
      });
      await reserveAsFriend(token, gift.id);

      expect(await myReservations(token)).toEqual({ Headphones: null });
    });

    it('shows the owner null: they never see who reserved', async () => {
      const { cookie, wishlistId, token } = await sharedList();
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
      });
      await reserveAsFriend(token, gift.id);

      expect(await myReservations(token, cookie)).toEqual({ Headphones: null });
    });

    it('shows null for a public list, even with my reservation left from when it was shared by link', async () => {
      const { cookie, wishlistId, token } = await sharedList('link');
      const gift = await createGift(cookie, wishlistId, {
        title: 'Headphones',
      });
      const friend = await signedInUser(app);
      await reserve(friend.cookie, token, gift.id);
      // Switching visibility resets the link, so a new one is created.
      await setVisibility(cookie, wishlistId, 'public');
      const publicToken = await rotateShareLink(cookie, wishlistId);

      expect(await myReservations(publicToken, friend.cookie)).toEqual({
        Headphones: null,
      });
    });

    it.each([
      ['an unknown session id', async () => `${SESSION_COOKIE}=not-a-session`],
      [
        'the cookie of a signed-out session',
        async () => {
          const { cookie } = await signedInUser(app);
          await http()
            .post('/v1/auth/sign-out')
            .set('Cookie', cookie)
            .expect(204);
          return cookie;
        },
      ],
    ])(
      'treats %s as a guest, not as a 401',
      async (_case, staleCookie: () => Promise<string>) => {
        const { cookie, wishlistId, token } = await sharedList();
        await createGift(cookie, wishlistId, { title: 'Headphones' });

        expect(await myReservations(token, await staleCookie())).toEqual({
          Headphones: null,
        });
      },
    );
  });

  // The link is reset by PATCH /v1/wishlists/:id, but what matters is whether
  // a guest can still open it, so these tests live here.
  describe('PATCH /v1/wishlists/:id and the share link', () => {
    it('resets the link when visibility changes, and it stays dead after switching back', async () => {
      const { cookie, wishlistId, token } = await sharedList();

      const { body: afterPrivate } = await setVisibility(
        cookie,
        wishlistId,
        'private',
      );
      const { body: afterLink } = await setVisibility(
        cookie,
        wishlistId,
        'link',
      );

      expect(afterPrivate.shareToken).toBeNull();
      expect(afterLink.shareToken).toBeNull();
      expectProblem(await openShared(token), 404);
    });

    it('resets the link on a switch between link and public too', async () => {
      const { cookie, wishlistId, token } = await sharedList('link');

      const { body } = await setVisibility(cookie, wishlistId, 'public');

      expect(body.shareToken).toBeNull();
      expectProblem(await openShared(token), 404);
    });

    it('keeps the link when the same visibility is sent', async () => {
      const { cookie, wishlistId, token } = await sharedList('link');

      const { body } = await setVisibility(cookie, wishlistId, 'link');

      expect(body.shareToken).toBe(token);
      await openShared(token).expect(200);
    });

    it('keeps the link when visibility is not sent', async () => {
      const { cookie, wishlistId, token } = await sharedList();

      const { body } = await http()
        .patch(`/v1/wishlists/${wishlistId}`)
        .set('Cookie', cookie)
        .send({ title: 'Birthday 31' })
        .expect(200);

      expect(body.shareToken).toBe(token);
      await openShared(token).expect(200);
    });
  });
});
