import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { apiEnvSchema } from '../config/env.js';
import { createTypeOrmOptions } from './typeorm.options.js';

if (existsSync('.env')) {
  process.loadEnvFile();
}

const env = apiEnvSchema.parse(process.env);

export default new DataSource({
  ...createTypeOrmOptions(env),
  entities: [`${import.meta.dirname}/../**/*.entity.ts`],
  migrations: [`${import.meta.dirname}/migrations/*.ts`],
});
