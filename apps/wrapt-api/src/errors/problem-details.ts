import { HttpException } from '@nestjs/common';
import { STATUS_CODES } from 'node:http';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance: string;
  requestId: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export interface ProblemContext {
  instance: string;
  requestId: string;
}

// RFC 9457 media type for error responses
export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export const VALIDATION_FAILED_DETAIL = 'Request validation failed';
export const INTERNAL_ERROR_DETAIL = 'An unexpected error occurred';

export function toProblemDetails(
  exception: unknown,
  context: ProblemContext,
): ProblemDetails {
  if (!(exception instanceof HttpException)) {
    return { ...base(500, context), detail: INTERNAL_ERROR_DETAIL };
  }

  const problem = base(exception.getStatus(), context);
  const { detail, errors } = describe(exception.getResponse());

  if (detail && detail !== problem.title) {
    problem.detail = detail;
  }

  if (errors) problem.errors = errors;

  if (exception.errorCode) problem.code = exception.errorCode;

  return problem;
}

function base(status: number, context: ProblemContext): ProblemDetails {
  return {
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'Unknown Error',
    status,
    instance: context.instance,
    requestId: context.requestId,
  };
}

function describe(
  response: string | object,
): Pick<ProblemDetails, 'detail' | 'errors'> {
  if (typeof response === 'string') return { detail: response };

  if (!('message' in response)) return {};
  const { message } = response;

  if (typeof message === 'string') return { detail: message };

  if (Array.isArray(message)) return { detail: message.join('; ') };

  if (isRecord(message))
    return {
      detail: VALIDATION_FAILED_DETAIL,
      errors: message as Record<string, string[]>,
    };
  return {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
