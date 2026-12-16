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

export type LoggerOptions = {
  /** Hides secrets in request URLs, such as tokens that work as keys. */
  redactUrl?: (url: string) => string;
};

// The request as pino-std-serializers has already serialized it
type SerializedRequest = { url?: string; params?: unknown };

export function serializeRequest(
  req: SerializedRequest,
  redactUrl: (url: string) => string = (url) => url,
): SerializedRequest {
  if (typeof req.url === 'string') req.url = redactUrl(req.url);
  // nestjs-pino mounts its middleware on every route, so params is always the
  // path split into a `splat` array: a copy of the URL that would bypass
  // redactUrl. Undefined fields are left out of the JSON line.
  req.params = undefined;
  return req;
}

export function createLoggerParams(
  env: Pick<BaseEnv, 'NODE_ENV' | 'LOG_LEVEL'>,
  options: LoggerOptions = {},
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
      // set-cookie carries the session id after sign-in: whoever reads the
      // logs could sign in as the user
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
      ],
      serializers: {
        req: (req: SerializedRequest) =>
          serializeRequest(req, options.redactUrl),
      },
    },
  } satisfies Params;
}
