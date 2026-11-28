import type { Params } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { Environment, type BaseEnv } from '../config/env.schema.js';

const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{1,64}$/;

export function resolveRequestId(
  header: string | string[] | undefined,
): string {
  if (typeof header === 'string' && SAFE_REQUEST_ID.test(header)) return header;
  return randomUUID();
}

export function createLoggerParams(
  env: Pick<BaseEnv, 'NODE_ENV' | 'LOG_LEVEL'>,
) {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      transport:
        env.NODE_ENV === Environment.Development
          ? {
              target: 'pino-pretty',
              options: { singleLine: true },
            }
          : undefined,
      genReqId: (req, res) => {
        const requestId = resolveRequestId(req.headers['x-request-id']);
        res.setHeader('X-Request-Id', requestId);
        return requestId;
      },
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
  } satisfies Params;
}
