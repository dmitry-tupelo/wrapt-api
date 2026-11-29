import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { createTypeOrmOptions } from './typeorm.options.js';

const env = {
  POSTGRES_DB: 'wrapt_db',
  POSTGRES_HOST: 'localhost',
  POSTGRES_PASSWORD: '123456',
  POSTGRES_PORT: 5432,
  POSTGRES_USER: 'wrapt_user',
};

describe('Typeorm config', () => {
  it('maps postgres env to typeorm options', () => {
    const params = createTypeOrmOptions(env);

    expect(params).toMatchObject({
      database: 'wrapt_db',
      host: 'localhost',
      port: 5432,
      username: 'wrapt_user',
      password: '123456',
    });
  });

  it('never synchronizes schema automatically', () => {
    const params = createTypeOrmOptions(env);

    expect(params.synchronize).toBe(false);
  });

  it('uses snake_case naming strategy', () => {
    const options = createTypeOrmOptions(env);

    expect(options.namingStrategy).toBeInstanceOf(SnakeNamingStrategy);
  });
  it('converts property names to snake_case columns', () => {
    const { namingStrategy } = createTypeOrmOptions(env);

    expect(namingStrategy.columnName('createdAt', '', [])).toBe('created_at');
    expect(namingStrategy.joinColumnName('owner', 'id')).toBe('owner_id');
  });
});
