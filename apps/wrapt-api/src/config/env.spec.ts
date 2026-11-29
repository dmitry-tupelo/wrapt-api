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
