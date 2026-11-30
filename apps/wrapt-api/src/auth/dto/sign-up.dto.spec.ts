import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignUpDto } from './sign-up.dto.js';

describe('SignUpDto', () => {
  it('rejects an invalid email', async () => {
    const dto = plainToInstance(SignUpDto, {
      email: 'test string',
      password: '1234145453412',
    });
    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual(['email']);
  });

  it('rejects a short password', async () => {
    const dto = plainToInstance(SignUpDto, {
      email: 'test@email.com',
      password: '',
    });
    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual(['password']);
  });

  it('rejects empty email and password', async () => {
    const dto = plainToInstance(SignUpDto, { email: '', password: '' });
    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual(['email', 'password']);
  });

  it('rejects empty object', async () => {
    const dto = plainToInstance(SignUpDto, {});
    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual(['email', 'password']);
  });

  it('accepts a long valid email', async () => {
    const longEmail = `${'a'.repeat(60)}@${'b'.repeat(60)}.${'c'.repeat(60)}.example.com`;
    const dto = plainToInstance(SignUpDto, {
      email: longEmail,
      password: '1235343465121',
    });
    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual([]);
  });

  it('rejects long password', async () => {
    const dto = plainToInstance(SignUpDto, {
      email: 'valid@example.com',
      password: 'a'.repeat(129),
    });
    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual(['password']);
  });

  it('accepts valid data', async () => {
    const dto = plainToInstance(SignUpDto, {
      email: 'test@email.com',
      password: '12343242543534',
    });
    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual([]);
  });
});
