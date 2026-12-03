import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

export const TEST_PASSWORD = 'correct horse battery';
export const SESSION_COOKIE = '__Host-sid';

export type SignedInUser = {
  user: { id: string; email: string };
  /** The session cookie as `name=value`, ready for a Cookie header. */
  cookie: string;
};

/**
 * Signs up a new user and signs them in. A fresh user per test keeps tests
 * independent of each other and of the order they run in.
 * The cookie is returned rather than kept in request.agent(): it is Secure,
 * and an agent keeps it to itself over plain HTTP.
 */
export async function signedInUser(
  app: INestApplication<App>,
): Promise<SignedInUser> {
  const credentials = {
    email: `user-${randomUUID()}@example.com`,
    password: TEST_PASSWORD,
  };
  const http = () => request(app.getHttpServer());

  const { body: user } = await http()
    .post('/v1/auth/sign-up')
    .send(credentials)
    .expect(201);
  const response = await http()
    .post('/v1/auth/sign-in')
    .send(credentials)
    .expect(200);

  const header = response.headers['set-cookie'] as unknown as
    string[] | undefined;
  const line = header?.find((l) => l.startsWith(`${SESSION_COOKIE}=`));
  if (!line) throw new Error('sign-in set no session cookie');

  return {
    user: user as SignedInUser['user'],
    cookie: line.split(';')[0],
  };
}
