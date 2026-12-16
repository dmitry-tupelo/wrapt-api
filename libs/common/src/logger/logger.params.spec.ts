import { pino } from 'pino';
import { Environment, LogLevel } from '../config/env.schema.js';
import {
  createLoggerParams,
  resolveRequestId,
  serializeRequest,
} from './logger.params.js';

describe('createLoggerParams', () => {
  it('uses LOG_LEVEL as pino level', () => {
    const params = createLoggerParams({
      NODE_ENV: Environment.Production,
      LOG_LEVEL: LogLevel.Warn,
    });

    expect(params.pinoHttp.level).toBe(LogLevel.Warn);
  });

  it('enables pino-pretty in development', () => {
    const params = createLoggerParams({
      NODE_ENV: Environment.Development,
      LOG_LEVEL: LogLevel.Warn,
    });

    expect(params.pinoHttp.transport).toMatchObject({ target: 'pino-pretty' });
  });

  it('prints plain JSON outside development', () => {
    const params = createLoggerParams({
      NODE_ENV: Environment.Production,
      LOG_LEVEL: LogLevel.Warn,
    });

    expect(params.pinoHttp.transport).toBe(undefined);
  });

  // Runs a real pino with the configured paths, so a path that pino reads
  // differently from what we meant fails here too
  it('redacts credentials in request and response headers', () => {
    const params = createLoggerParams({
      NODE_ENV: Environment.Production,
      LOG_LEVEL: LogLevel.Warn,
    });
    let line = '';
    const logger = pino(
      { redact: params.pinoHttp.redact },
      { write: (chunk: string) => (line += chunk) },
    );

    logger.info({
      req: {
        headers: { authorization: 'Bearer secret-1', cookie: 'sid=secret-2' },
      },
      res: {
        headers: {
          'set-cookie': '__Host-sid=secret-3; Path=/; HttpOnly; Secure',
          'x-request-id': 'abc',
        },
      },
    });

    expect(line).not.toContain('secret');
    expect(JSON.parse(line)).toMatchObject({
      req: { headers: { authorization: '[Redacted]', cookie: '[Redacted]' } },
      res: { headers: { 'set-cookie': '[Redacted]', 'x-request-id': 'abc' } },
    });
  });

  it('serializes requests with the given redactUrl', () => {
    const params = createLoggerParams(
      { NODE_ENV: Environment.Production, LOG_LEVEL: LogLevel.Warn },
      { redactUrl: (url) => url.replace('secret', '***') },
    );

    expect(params.pinoHttp.serializers.req({ url: '/a/secret' })).toMatchObject(
      { url: '/a/***' },
    );
  });
});

describe('serializeRequest', () => {
  it('applies redactUrl to the url', () => {
    const req = serializeRequest({ url: '/a/secret' }, (url) =>
      url.replace('secret', '***'),
    );

    expect(req.url).toBe('/a/***');
  });

  it('keeps the url without redactUrl', () => {
    expect(serializeRequest({ url: '/a/b' }).url).toBe('/a/b');
  });

  // params is the URL split by nestjs-pino's catch-all route: a second copy of it
  it('drops params, which repeat the url', () => {
    const req = serializeRequest({
      url: '/a/b',
      params: { splat: ['a', 'secret'] },
    });

    expect(JSON.stringify(req)).not.toContain('secret');
  });
});

describe('resolveRequestId', () => {
  it('keeps safe incoming id', () => {
    expect(resolveRequestId('abc-123')).toBe('abc-123');
  });
  it('generates uuid when header is missing', () => {
    expect(resolveRequestId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('generates uuid for unsafe id', () => {
    expect(resolveRequestId('')).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId('asda\nsdasd')).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId('a'.repeat(65))).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('generates uuid when header is sent twice', () => {
    expect(resolveRequestId(['a', 'b'])).toMatch(/^[0-9a-f-]{36}$/);
  });
});
