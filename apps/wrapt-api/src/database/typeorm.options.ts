import type { DataSourceOptions } from 'typeorm';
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
  } satisfies DataSourceOptions;
};
