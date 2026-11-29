import type { DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { ApiEnv } from '../config/env.js';

export const createTypeOrmOptions = (
  env: Pick<
    ApiEnv,
    | 'POSTGRES_DB'
    | 'POSTGRES_HOST'
    | 'POSTGRES_PASSWORD'
    | 'POSTGRES_PORT'
    | 'POSTGRES_USER'
  >,
) => {
  return {
    type: 'postgres',
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    username: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DB,
    synchronize: false,
    // TODO: replace with our own SnakeNamingStrategy (extends DefaultNamingStrategy);
    // this package is unmaintained since 2022 and only declares TypeORM 0.2/0.3 support,
    // it is installed via "overrides" in package.json.
    namingStrategy: new SnakeNamingStrategy(),
  } satisfies DataSourceOptions;
};
