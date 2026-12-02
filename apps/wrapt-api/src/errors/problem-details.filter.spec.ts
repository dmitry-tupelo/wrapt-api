import {
  type ArgumentsHost,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { INTERNAL_ERROR_DETAIL } from './problem-details.js';
import { ProblemDetailsFilter } from './problem-details.filter.js';

describe('ProblemDetailsFilter', () => {
  // Only the adapter methods the filter calls
  const httpAdapter = {
    getRequestUrl: vi.fn(),
    setHeader: vi.fn(),
    reply: vi.fn(),
  };
  // Opaque object: the filter only passes it to the adapter
  const response = {};

  // What Nest hands to catch(): switchToHttp() gives access to req and res
  function hostFor(request: object): ArgumentsHost {
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;
  }

  // A request that went through pino-http, which set `id`
  const host = hostFor({ id: 'req-123', headers: {} });

  let filter: ProblemDetailsFilter;
  let logError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetAllMocks();
    httpAdapter.getRequestUrl.mockReturnValue('/auth/sign-up');
    logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

    filter = new ProblemDetailsFilter({
      httpAdapter,
    } as unknown as HttpAdapterHost);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('replies with the status and the problem as the body', () => {
    filter.catch(new ConflictException('Email is already taken'), host);

    expect(httpAdapter.reply).toHaveBeenCalledWith(
      response,
      {
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        detail: 'Email is already taken',
        instance: '/auth/sign-up',
        requestId: 'req-123',
      },
      409,
    );
  });

  it('leaves the query string out of instance', () => {
    // Query strings may carry tokens (e.g. a share link token): keep them out of the body
    httpAdapter.getRequestUrl.mockReturnValue('/wishlists?token=secret');

    filter.catch(new ConflictException(), host);

    const [, body] = httpAdapter.reply.mock.calls[0];
    expect(body).toMatchObject({ instance: '/wishlists' });
  });

  it('leaves the query string out of detail too', () => {
    // Nest's own 404 for an unknown route: `Cannot ${method} ${url}`
    httpAdapter.getRequestUrl.mockReturnValue('/nope?token=secret');

    filter.catch(new NotFoundException('Cannot GET /nope?token=secret'), host);

    const [, body] = httpAdapter.reply.mock.calls[0];
    expect(body).toMatchObject({ detail: 'Cannot GET /nope' });
  });

  it('sets the problem+json content type before replying', () => {
    filter.catch(new ConflictException(), host);

    expect(httpAdapter.setHeader).toHaveBeenCalledWith(
      response,
      'Content-Type',
      'application/problem+json',
    );
    // Express keeps a Content-Type that is already set, so the order matters
    const [setHeaderOrder] = httpAdapter.setHeader.mock.invocationCallOrder;
    const [replyOrder] = httpAdapter.reply.mock.invocationCallOrder;
    expect(setHeaderOrder).toBeLessThan(replyOrder);
  });

  it('logs an unexpected error with its stack and hides it from the client', () => {
    const error = new Error('connect ECONNREFUSED');

    filter.catch(error, host);

    // The original Error goes to the log: nestjs-pino puts its stack into `err`
    expect(logError).toHaveBeenCalledWith(error);
    expect(httpAdapter.reply).toHaveBeenCalledWith(
      response,
      expect.objectContaining({ status: 500, detail: INTERNAL_ERROR_DETAIL }),
      500,
    );
  });

  it('does not log client errors', () => {
    // pino-http already logs every request with its status code
    filter.catch(new ConflictException(), host);

    expect(logError).not.toHaveBeenCalled();
  });

  it('leaves X-Request-Id to pino-http when the request has an id', () => {
    filter.catch(new ConflictException(), host);

    expect(httpAdapter.setHeader).not.toHaveBeenCalledWith(
      response,
      'X-Request-Id',
      expect.anything(),
    );
  });

  // Nest's CSRF check runs before any middleware, so pino-http never set `id`
  describe('when the request was refused before middleware', () => {
    it("takes a safe id from the client's X-Request-Id header", () => {
      filter.catch(
        new ConflictException(),
        hostFor({ headers: { 'x-request-id': 'client-42' } }),
      );

      const [, body] = httpAdapter.reply.mock.calls[0];
      expect(body).toMatchObject({ requestId: 'client-42' });
      expect(httpAdapter.setHeader).toHaveBeenCalledWith(
        response,
        'X-Request-Id',
        'client-42',
      );
    });

    it('generates an id when the client sent none', () => {
      filter.catch(new ConflictException(), hostFor({ headers: {} }));

      const [, body] = httpAdapter.reply.mock.calls[0];
      expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
      // The header and the body carry the same id
      expect(httpAdapter.setHeader).toHaveBeenCalledWith(
        response,
        'X-Request-Id',
        body.requestId,
      );
    });
  });
});
