import { Environment, LogLevel } from '@app/common';
import { apiEnvSchema } from './env.js';

describe('API schema', () => {
  it('postgres envs', () => {
    const res = apiEnvSchema.safeParse({
      LOG_LEVEL: LogLevel.Error,
      NODE_ENV: Environment.Development,
      POSTGRES_HOST: 'localhost',
      POSTGRES_PORT: '5432',
      POSTGRES_DB: 'wrapt',
      POSTGRES_USER: 'wrapt_user',
      POSTGRES_PASSWORD: '123456',
    });

    expect(res.data?.POSTGRES_PORT).toBe(5432);
    expect(res.success).toBe(true);
  });

  it('postgres envs without password field', () => {
    const res = apiEnvSchema.safeParse({
      LOG_LEVEL: LogLevel.Error,
      NODE_ENV: Environment.Development,
      POSTGRES_HOST: 'localhost',
      POSTGRES_PORT: '5432',
      POSTGRES_DB: 'wrapt',
      POSTGRES_USER: 'wrapt_user',
    });

    expect(res.success).toBe(false);
  });

  it('postgres envs with non-valid password field', () => {
    const res = apiEnvSchema.safeParse({
      LOG_LEVEL: LogLevel.Error,
      NODE_ENV: Environment.Development,
      POSTGRES_HOST: 'localhost',
      POSTGRES_PORT: '5432',
      POSTGRES_DB: 'wrapt',
      POSTGRES_USER: 'wrapt_user',
      POSTGRES_PASSWORD: '',
    });

    expect(res.success).toBe(false);
  });
});

describe('TRUSTED_ORIGINS', () => {
  const trustedOrigins = apiEnvSchema.shape.TRUSTED_ORIGINS;

  it('is an empty list when missing or empty', () => {
    expect(trustedOrigins.parse(undefined)).toEqual([]);
    expect(trustedOrigins.parse('')).toEqual([]);
  });

  it('splits a comma-separated list and trims spaces', () => {
    expect(
      trustedOrigins.parse('https://wrapt.app, http://localhost:5173'),
    ).toEqual(['https://wrapt.app', 'http://localhost:5173']);
  });

  it.each([
    ['a trailing slash', 'https://wrapt.app/'],
    ['a path', 'https://wrapt.app/lists'],
    ['a query', 'https://wrapt.app?x=1'],
    ['upper case', 'https://Wrapt.app'],
    ['the default port', 'https://wrapt.app:443'],
    ['no scheme', 'wrapt.app'],
  ])('rejects an origin with %s', (_, value) => {
    expect(trustedOrigins.safeParse(value).success).toBe(false);
  });
});

describe('SWAGGER_ENABLED', () => {
  const swaggerEnabled = apiEnvSchema.shape.SWAGGER_ENABLED;

  it('is off when missing', () => {
    expect(swaggerEnabled.parse(undefined)).toBe(false);
  });

  it('parses true and false strings', () => {
    expect(swaggerEnabled.parse('true')).toBe(true);
    expect(swaggerEnabled.parse('false')).toBe(false);
  });

  it('rejects other values', () => {
    expect(swaggerEnabled.safeParse('yes please').success).toBe(false);
  });
});
