import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  Logger,
} from '@nestjs/common';
import { resolveRequestId } from '@app/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage } from 'node:http';
import { PROBLEM_CONTENT_TYPE, toProblemDetails } from './problem-details.js';

// Catches everything, including CSRF 403 and 404 thrown before routing
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const ctx = host.switchToHttp();

    const request = ctx.getRequest<IncomingMessage>();
    const response = ctx.getResponse<unknown>();

    const fullUrl: string = httpAdapter.getRequestUrl(request);
    // The query string may carry tokens: keep it out of the response body
    const requestUrl = fullUrl.split('?')[0];

    // pino-http sets `id`, but Nest's CSRF check refuses requests before any
    // middleware runs: then the filter resolves the id the same way genReqId does
    let requestId = request.id as string | undefined;
    if (!requestId) {
      requestId = resolveRequestId(request.headers['x-request-id']);
      httpAdapter.setHeader(response, 'X-Request-Id', requestId);
    }

    const problem = toProblemDetails(exception, {
      instance: requestUrl,
      requestId,
    });
    // Nest's own 404 for an unknown route repeats the full URL in its message
    if (problem.detail && fullUrl !== requestUrl) {
      problem.detail = problem.detail.replaceAll(fullUrl, requestUrl);
    }

    if (problem.status >= 500) {
      this.logger.error(exception);
    }

    httpAdapter.setHeader(response, 'Content-Type', PROBLEM_CONTENT_TYPE);
    httpAdapter.reply(response, problem, problem.status);
  }
}
