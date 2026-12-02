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
const SESSION_COOKIE = '__Host-sid';
// The web app: another origin than the API, but trusted with the session cookie.
const TRUSTED_ORIGIN = 'https://wrapt.app';
const EVIL_ORIGIN = 'https://evil.example';

// The database is shared by every test in this file: a unique email per test
// keeps them independent of each other and of the order they run in.
function uniqueEmail(): string {
  return `user-${randomUUID()}@example.com`;
}

// The full Set-Cookie line of the session cookie, or undefined.
function sessionSetCookie(response: request.Response): string | undefined {
  const header = response.headers['set-cookie'] as unknown as
    string[] | undefined;
  return header?.find((line) => line.startsWith(`${SESSION_COOKIE}=`));
}

// One app and one database for every auth route: starting a Postgres
// container is the slow part, so the file pays for it once.
describe('auth (e2e)', () => {
  let database: StartedPostgreSqlContainer;
  let app: INestApplication<App>;

  beforeAll(async () => {
    database = await startTestDatabase();
    // Set here, not taken from .env, so the CSRF tests know the trusted list.
    process.env.TRUSTED_ORIGINS = TRUSTED_ORIGIN;
    // Imported only after the test database is up: ConfigModule.forRoot() reads
    // process.env when app.module.ts is evaluated.
    const { AppModule } = await import('./../src/app.module.js');
    const { setupApp } = await import('./../src/setup-app.js');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // The default scrypt cost (~0.3 s and 128 MiB per hash) only slows tests down.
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

  function signUp(body: object) {
    return request(app.getHttpServer()).post('/v1/auth/sign-up').send(body);
  }

  function signIn(body: object) {
    return request(app.getHttpServer()).post('/v1/auth/sign-in').send(body);
  }

  // The cookie is sent by hand rather than through request.agent(): the
  // session cookie is Secure, and an agent keeps it to itself over plain HTTP.
  function me(cookie?: string) {
    const call = request(app.getHttpServer()).get('/v1/auth/me');
    return cookie ? call.set('Cookie', cookie) : call;
  }

  async function findStoredUsers(
    email: string,
  ): Promise<{ password_hash: string }[]> {
    return app
      .get(DataSource)
      .query('SELECT password_hash FROM users WHERE email = $1', [email]);
  }

  function signOut(cookie?: string) {
    const call = request(app.getHttpServer()).post('/v1/auth/sign-out');
    return cookie ? call.set('Cookie', cookie) : call;
  }

  function signOutAll(cookie?: string) {
    const call = request(app.getHttpServer()).post('/v1/auth/sign-out-all');
    return cookie ? call.set('Cookie', cookie) : call;
  }

  async function countSessions(userId: string): Promise<number> {
    const [{ count }]: { count: number }[] = await app
      .get(DataSource)
      .query('SELECT count(*)::int AS count FROM sessions WHERE user_id = $1', [
        userId,
      ]);
    return count;
  }

  // Signs an existing user in once more: another browser, another session.
  // Returns the cookie as `name=value`, ready for a Cookie header.
  async function signInCookie(email: string): Promise<string> {
    const response = await signIn({ email, password: PASSWORD }).expect(200);
    const cookie = sessionSetCookie(response)?.split(';')[0];
    if (!cookie) throw new Error('sign-in did not set the session cookie');
    return cookie;
  }

  // Registers a fresh user, signs in, and returns the user and the cookie
  // (`name=value`, ready for a Cookie header).
  async function signedInUser() {
    const email = uniqueEmail();
    const { body: user } = await signUp({ email, password: PASSWORD }).expect(
      201,
    );
    const cookie = await signInCookie(email);
    return { user: user as { id: string; email: string }, cookie };
  }

  // The browser drops a cookie only for a Set-Cookie with the same name, domain
  // and path and an expiry in the past. A __Host- cookie is also accepted only
  // with Secure, Path=/ and no Domain, so a clearing header without them would
  // be ignored and leave the old cookie in place.
  function expectSessionCookieCleared(response: request.Response): void {
    const cookie = sessionSetCookie(response);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
    expect(cookie).toMatch(/;\s*Path=\/(;|$)/i);
    expect(cookie).toMatch(/;\s*Secure/i);
    expect(cookie).not.toMatch(/;\s*Domain=/i);

    const maxAge = /;\s*Max-Age=(-?\d+)/i.exec(cookie!)?.[1];
    const expires = /;\s*Expires=([^;]+)/i.exec(cookie!)?.[1];
    const expired =
      (maxAge !== undefined && Number(maxAge) <= 0) ||
      (expires !== undefined && Date.parse(expires) <= Date.now());
    expect(expired).toBe(true);
  }

  describe('POST /auth/sign-up', () => {
    it('creates a user without signing in and returns it without the password hash', async () => {
      const email = uniqueEmail();

      const response = await signUp({ email, password: PASSWORD }).expect(201);

      // Exact shape: fails on any extra field, whatever it is called.
      expect(response.body).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        email,
        createdAt: expect.any(String),
      });
      expect(sessionSetCookie(response)).toBeUndefined();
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
        status: 409,
        detail: 'Email is already registered',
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

  describe('POST /auth/sign-in', () => {
    it('answers 200 with the user and sets a hardened session cookie', async () => {
      const email = uniqueEmail();
      const { body: user } = await signUp({ email, password: PASSWORD }).expect(
        201,
      );

      const response = await signIn({ email, password: PASSWORD }).expect(200);

      expect(response.body).toEqual(user);
      const cookie = sessionSetCookie(response);
      expect(cookie).toBeDefined();
      expect(cookie).toMatch(/;\s*HttpOnly/i);
      expect(cookie).toMatch(/;\s*Secure/i);
      expect(cookie).toMatch(/;\s*SameSite=Lax/i);
    });

    it('accepts the email in another case (citext)', async () => {
      const email = uniqueEmail();
      await signUp({ email, password: PASSWORD }).expect(201);

      await signIn({ email: email.toUpperCase(), password: PASSWORD }).expect(
        200,
      );
    });

    it('answers a wrong password and an unknown email the same way, with no cookie', async () => {
      const email = uniqueEmail();
      await signUp({ email, password: PASSWORD }).expect(201);

      const wrongPassword = await signIn({
        email,
        password: 'not the password',
      }).expect(401);
      const unknownEmail = await signIn({
        email: uniqueEmail(),
        password: 'not the password',
      }).expect(401);

      // Same body apart from requestId, which is unique to every request
      expect({ ...wrongPassword.body, requestId: null }).toEqual({
        ...unknownEmail.body,
        requestId: null,
      });
      expect(wrongPassword.body).toMatchObject({
        detail: 'Invalid email or password',
      });
      expect(sessionSetCookie(wrongPassword)).toBeUndefined();
      expect(sessionSetCookie(unknownEmail)).toBeUndefined();
    });

    it.each([
      ['an invalid email', { email: 'not-an-email', password: PASSWORD }],
      ['a missing password', { email: uniqueEmail() }],
    ])('answers 400 for %s', async (_case, body) => {
      await signIn(body).expect(400);
    });
  });

  describe('GET /auth/me', () => {
    // The one test that needs every piece at once: sign-in creates the
    // session, SessionAuth is registered with the guard and loads the user
    // by the session's userId.
    it('returns the signed-in user for the session cookie', async () => {
      const { user, cookie } = await signedInUser();

      const response = await me(cookie).expect(200);

      expect(response.body).toEqual(user);
    });

    // The session lives in Postgres (TypeOrmSessionStore), not in the
    // process: one row per sign-in, keyed by a hash of the cookie token.
    it('stores the session in the sessions table, never the cookie token itself', async () => {
      const { user, cookie } = await signedInUser();
      const token = cookie.slice(`${SESSION_COOKIE}=`.length);

      const rows: { id: string }[] = await app
        .get(DataSource)
        .query('SELECT id FROM sessions WHERE user_id = $1', [user.id]);

      expect(rows).toHaveLength(1);
      expect(rows[0].id).not.toBe(token);
      expect(rows[0].id).not.toContain(token);
    });

    it('answers 401 once the session row is gone', async () => {
      const { user, cookie } = await signedInUser();
      await me(cookie).expect(200);

      await app
        .get(DataSource)
        .query('DELETE FROM sessions WHERE user_id = $1', [user.id]);

      await me(cookie).expect(401);
    });

    it('answers 401 without a cookie', async () => {
      await me().expect(401);
    });

    it('answers 401 for a session cookie the server never issued', async () => {
      await me(`${SESSION_COOKIE}=not-a-real-session`).expect(401);
    });
  });

  describe('POST /auth/sign-out', () => {
    it('ends the session on the server and clears the cookie', async () => {
      const { user, cookie } = await signedInUser();
      await me(cookie).expect(200);

      const response = await signOut(cookie).expect(204);

      expect(response.text).toBe('');
      expectSessionCookieCleared(response);
      // Not just a cleared cookie: a copy of the old one no longer works.
      await me(cookie).expect(401);
      expect(await countSessions(user.id)).toBe(0);
    });

    it('ends only this browser session, not the other ones of the user', async () => {
      const { user, cookie } = await signedInUser();
      const otherBrowser = await signInCookie(user.email);

      await signOut(cookie).expect(204);

      await me(cookie).expect(401);
      await me(otherBrowser).expect(200);
      expect(await countSessions(user.id)).toBe(1);
    });

    it('answers 401 without a session', async () => {
      await signOut().expect(401);
    });

    it('answers 401 for a session that was already ended', async () => {
      const { cookie } = await signedInUser();
      await signOut(cookie).expect(204);

      await signOut(cookie).expect(401);
    });
  });

  describe('POST /auth/sign-out-all', () => {
    it('ends every session of the user, this one included, and clears the cookie', async () => {
      const { user, cookie } = await signedInUser();
      const otherBrowser = await signInCookie(user.email);
      expect(await countSessions(user.id)).toBe(2);

      const response = await signOutAll(cookie).expect(204);

      expect(response.text).toBe('');
      expectSessionCookieCleared(response);
      await me(cookie).expect(401);
      await me(otherBrowser).expect(401);
      expect(await countSessions(user.id)).toBe(0);
    });

    // The user id comes from the session, never from the request, so one
    // user cannot sign another one out.
    it('leaves the sessions of other users alone', async () => {
      const alice = await signedInUser();
      const bob = await signedInUser();

      await signOutAll(alice.cookie).expect(204);

      await me(bob.cookie).expect(200);
      expect(await countSessions(bob.user.id)).toBe(1);
    });

    it('answers 401 without a session', async () => {
      await signOutAll().expect(401);
    });
  });

  // A page on another origin makes the user's browser send a request with the
  // session cookie attached (CSRF). The browser says where the request comes
  // from in Origin and, on HTTPS and localhost, in Sec-Fetch-Site; supertest
  // sends neither, so each test sets them the way a browser would.
  // Two layers refuse such writes: app.enableCsrfProtection() answers 403
  // before routing, and behind it @nestjs/authentication ignores the cookie.
  describe('cross-origin requests (CSRF)', () => {
    function fromBrowser(
      call: request.Test,
      origin: string,
      site?: 'same-origin' | 'same-site' | 'cross-site',
    ) {
      call.set('Origin', origin);
      return site ? call.set('Sec-Fetch-Site', site) : call;
    }

    it.each([
      ['Origin only (old browser or plain HTTP)', undefined],
      ['Sec-Fetch-Site: cross-site', 'cross-site' as const],
    ])('refuses a write from another site: %s', async (_case, site) => {
      const { user, cookie } = await signedInUser();

      await fromBrowser(signOut(cookie), EVIL_ORIGIN, site).expect(403);

      // The session survived: the forged request changed nothing.
      await me(cookie).expect(200);
      expect(await countSessions(user.id)).toBe(1);
    });

    // SameSite=Lax lets the cookie through here: for the browser a sibling
    // subdomain is the same site. Only the origin check stops it.
    it('refuses a write from an untrusted subdomain of the same site', async () => {
      const { user, cookie } = await signedInUser();

      await fromBrowser(
        signOutAll(cookie),
        'https://evil.wrapt.app',
        'same-site',
      ).expect(403);

      expect(await countSessions(user.id)).toBe(1);
    });

    it('refuses a sign-in from another site and starts no session', async () => {
      const email = uniqueEmail();
      const { body: user } = await signUp({ email, password: PASSWORD }).expect(
        201,
      );

      const response = await fromBrowser(
        signIn({ email, password: PASSWORD }),
        EVIL_ORIGIN,
        'cross-site',
      ).expect(403);

      expect(sessionSetCookie(response)).toBeUndefined();
      expect(await countSessions((user as { id: string }).id)).toBe(0);
    });

    // Sign-up is @Public() and uses no cookie, so only the app-wide check
    // (app.enableCsrfProtection) stops another site from registering accounts
    // through its visitors' browsers.
    it('refuses a sign-up from another site and creates no user', async () => {
      const email = uniqueEmail();

      await fromBrowser(
        signUp({ email, password: PASSWORD }),
        EVIL_ORIGIN,
        'cross-site',
      ).expect(403);

      expect(await findStoredUsers(email)).toHaveLength(0);
    });

    it('lets the trusted web app sign up', async () => {
      await fromBrowser(
        signUp({ email: uniqueEmail(), password: PASSWORD }),
        TRUSTED_ORIGIN,
        'same-site',
      ).expect(201);
    });

    it('lets the trusted web app sign in and sign out with the cookie', async () => {
      const email = uniqueEmail();
      await signUp({ email, password: PASSWORD }).expect(201);

      const signedIn = await fromBrowser(
        signIn({ email, password: PASSWORD }),
        TRUSTED_ORIGIN,
        'same-site',
      ).expect(200);
      const cookie = sessionSetCookie(signedIn)?.split(';')[0];
      expect(cookie).toBeDefined();

      await fromBrowser(signOut(cookie), TRUSTED_ORIGIN, 'same-site').expect(
        204,
      );
      await me(cookie).expect(401);
    });

    it('accepts a write whose Origin is the API itself', async () => {
      const { cookie } = await signedInUser();
      // As if the API ran on its own domain: Origin names the Host the request
      // went to (443 is the default port of https, so it is left out of Host).
      const call = signOut(cookie).set('Host', 'api.wrapt.app');

      await fromBrowser(call, 'https://api.wrapt.app').expect(204);
    });

    // GET is never checked, so a GET route must not change anything:
    // anyone's page can make the browser send it with the cookie.
    it('does not check reads: GET from another site still sees the session', async () => {
      const { user, cookie } = await signedInUser();

      const response = await fromBrowser(
        me(cookie),
        EVIL_ORIGIN,
        'cross-site',
      ).expect(200);

      expect(response.body).toEqual(user);
    });
  });
});
