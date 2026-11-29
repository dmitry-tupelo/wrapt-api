import { createTypeOrmOptions } from './typeorm.options.js';

describe('Typeorm config', () => {
  it('maps postgres env to typeorm options', () => {
    const params = createTypeOrmOptions({
      POSTGRES_DB: 'wrapt_db',
      POSTGRES_HOST: 'localhost',
      POSTGRES_PASSWORD: '123456',
      POSTGRES_PORT: 5432,
      POSTGRES_USER: 'wrapt_user',
    });

    expect(params).toMatchObject({
      database: 'wrapt_db',
      host: 'localhost',
      port: 5432,
      username: 'wrapt_user',
      password: '123456',
    });
  });

  it('never synchronizes schema automatically', () => {
    const params = createTypeOrmOptions({
      POSTGRES_DB: 'wrapt_db',
      POSTGRES_HOST: 'localhost',
      POSTGRES_PASSWORD: '123456',
      POSTGRES_PORT: 5432,
      POSTGRES_USER: 'wrapt_user',
    });

    expect(params.synchronize).toBe(false);
  });
});
