import { STATUS_CODES } from 'node:http';
import type { Response } from 'supertest';

/**
 * Checks what every error response of the API shares: an RFC 9457 problem
 * served as application/problem+json, whose requestId is the X-Request-Id
 * header (the id the logs carry).
 */
export function expectProblem(response: Response, status: number): void {
  expect(response.status).toBe(status);
  expect(response.headers['content-type']).toMatch(
    /^application\/problem\+json/,
  );
  expect(response.body).toMatchObject({
    type: 'about:blank',
    title: STATUS_CODES[status],
    status,
    instance: expect.stringMatching(/^\//),
    requestId: expect.any(String),
  });
  expect(response.body.requestId).toBe(response.headers['x-request-id']);
}
