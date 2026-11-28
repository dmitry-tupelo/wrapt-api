import { Environment, LogLevel } from '../config/env.schema.js';
import { createLoggerParams, resolveRequestId } from './logger.params.js';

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

  it('redacts auth headers', () => {
    const params = createLoggerParams({
      NODE_ENV: Environment.Development,
      LOG_LEVEL: LogLevel.Warn,
    });

    expect(params.pinoHttp.redact).toContain('req.headers.authorization');
    expect(params.pinoHttp.redact).toContain('req.headers.cookie');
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
