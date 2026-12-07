import { BadRequestException } from '@nestjs/common';
import { ParseShareTokenPipe } from './parse-share-token.pipe.js';
import { generateShareToken } from './share-token.js';

// 22 base64url characters, including both URL-safe symbols
const VALID = 'abcDEF123-_abcDEF123-_';

describe('ParseShareTokenPipe', () => {
  const pipe = new ParseShareTokenPipe();

  it('returns a valid token unchanged', () => {
    expect(pipe.transform(VALID)).toBe(VALID);
  });

  // Ties the generator and the pattern together: if one changes, this fails
  it('accepts tokens from generateShareToken()', () => {
    for (let i = 0; i < 100; i++) {
      const token = generateShareToken();

      expect(pipe.transform(token)).toBe(token);
    }
  });

  // A /g flag would keep lastIndex between calls and fail the second one
  it('accepts the same token on repeated calls', () => {
    expect(pipe.transform(VALID)).toBe(VALID);
    expect(pipe.transform(VALID)).toBe(VALID);
  });

  it.each([
    ['an empty string', ''],
    ['21 characters', VALID.slice(0, 21)],
    ['23 characters', `${VALID}A`],
    ['"+" from standard base64', `+${VALID.slice(1)}`],
    ['"/" from standard base64', `/${VALID.slice(1)}`],
    ['"=" padding', `${VALID.slice(0, 20)}==`],
    ['surrounding whitespace', ` ${VALID} `],
    ['a trailing newline', `${VALID}\n`],
    ['a non-ASCII letter', `я${VALID.slice(1)}`],
    ['a token inside a longer string', `xx${VALID}xx`],
  ])('rejects %s with 400', (_case, value) => {
    expect(() => pipe.transform(value)).toThrow(BadRequestException);
  });
});
