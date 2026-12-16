import { generateShareToken } from '../wishlists/share-token.js';
import { redactShareToken } from './redact-share-token.js';

describe('redactShareToken', () => {
  it('hides the token of a shared wishlist', () => {
    const token = generateShareToken();

    expect(redactShareToken(`/v1/shared/${token}`)).toBe(
      '/v1/shared/[REDACTED]',
    );
  });

  it('keeps the query string', () => {
    expect(redactShareToken('/v1/shared/abc?utm_source=chat')).toBe(
      '/v1/shared/[REDACTED]?utm_source=chat',
    );
  });

  // Reservations live under the shared list: only the token segment goes
  it('hides the token in a longer path and keeps the rest', () => {
    const giftId = '01a28083-e440-72f4-a2ab-7b6921c7022a';

    expect(
      redactShareToken(`/v1/shared/abc/gifts/${giftId}/reservations`),
    ).toBe(`/v1/shared/[REDACTED]/gifts/${giftId}/reservations`);
  });

  it('hides a malformed token too', () => {
    expect(redactShareToken('/v1/shared/not-quite-a-token')).toBe(
      '/v1/shared/[REDACTED]',
    );
  });

  // Express matches routes case-insensitively, so /SHARED/ reaches the handler
  it('ignores the case of the path', () => {
    expect(redactShareToken('/v1/SHARED/abc')).toBe('/v1/shared/[REDACTED]');
  });

  it('hides the token in a path without the version', () => {
    expect(redactShareToken('/shared/abc')).toBe('/shared/[REDACTED]');
  });

  it.each(['/v1/wishlists', '/v1/wishlists/123/share-link', '/status'])(
    'leaves %s unchanged',
    (url) => {
      expect(redactShareToken(url)).toBe(url);
    },
  );
});
