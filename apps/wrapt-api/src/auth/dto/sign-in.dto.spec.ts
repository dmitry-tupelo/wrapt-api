import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignInDto } from './sign-in.dto.js';

async function invalidFields(body: object): Promise<string[]> {
  const errors = await validate(plainToInstance(SignInDto, body));
  return errors.map((e) => e.property);
}

describe('SignInDto', () => {
  it('accepts a valid email and password', async () => {
    expect(
      await invalidFields({ email: 'masha@example.com', password: 'secret' }),
    ).toEqual([]);
  });

  // Strength rules belong to sign-up: a password set under older, weaker
  // rules must still be able to sign in.
  it('accepts a password shorter than the sign-up minimum', async () => {
    expect(
      await invalidFields({ email: 'masha@example.com', password: 'abc' }),
    ).toEqual([]);
  });

  it('rejects an invalid email', async () => {
    expect(
      await invalidFields({ email: 'not-an-email', password: 'secret' }),
    ).toEqual(['email']);
  });

  it('rejects a password that is not a string', async () => {
    expect(
      await invalidFields({ email: 'masha@example.com', password: 12345678 }),
    ).toEqual(['password']);
  });

  it('rejects an empty body', async () => {
    expect(await invalidFields({})).toEqual(['email', 'password']);
  });
});
