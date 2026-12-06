import { baseEnvSchema } from '@app/common';
import * as z from 'zod';

const originSchema = z
  .string()
  .refine((value) => URL.canParse(value) && new URL(value).origin === value, {
    message:
      'Must be an origin: scheme://host[:port], lower-case, without a path or a trailing slash',
  });

export const apiEnvSchema = baseEnvSchema.extend({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  POSTGRES_HOST: z.string().min(1).default('localhost'),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  POSTGRES_DB: z.string().min(1),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  TRUSTED_ORIGINS: z
    .string()
    .default('')
    .transform((raw) =>
      raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    )
    .pipe(z.array(originSchema)),
  // Serves the API docs at /docs. Off unless set: the docs map every route.
  SWAGGER_ENABLED: z.stringbool().default(false),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;
