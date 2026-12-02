import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  INTERNAL_ERROR_DETAIL,
  VALIDATION_FAILED_DETAIL,
  toProblemDetails,
} from './problem-details.js';

const context = { instance: '/auth/sign-up', requestId: 'req-123' };

describe('toProblemDetails', () => {
  describe('HttpException', () => {
    it('takes status, title and detail from the exception', () => {
      const problem = toProblemDetails(
        new ConflictException('Email is already taken'),
        context,
      );

      expect(problem).toEqual({
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        detail: 'Email is already taken',
        instance: '/auth/sign-up',
        requestId: 'req-123',
      });
    });

    it('uses a string response as detail', () => {
      // new HttpException('...', status): getResponse() is the string itself
      const problem = toProblemDetails(
        new HttpException('Too many reservations', 429),
        context,
      );

      expect(problem).toMatchObject({
        status: 429,
        title: 'Too Many Requests',
        detail: 'Too many reservations',
      });
    });

    it('leaves detail out when it only repeats the title', () => {
      // new NotFoundException(): message is "Not Found", the same as the title
      const problem = toProblemDetails(new NotFoundException(), context);

      expect(problem).toMatchObject({ status: 404, title: 'Not Found' });
      expect(problem).not.toHaveProperty('detail');
    });

    it('passes errorCode through as code', () => {
      // What @nestjs/authentication throws on a protected route without a session
      const problem = toProblemDetails(
        new UnauthorizedException(undefined, {
          errorCode: 'missing_credentials',
        }),
        context,
      );

      expect(problem).toMatchObject({
        status: 401,
        code: 'missing_credentials',
      });
    });

    it('joins a list of messages into detail', () => {
      // ValidationPipe's default errorFormat ('list') produces this shape
      const problem = toProblemDetails(
        new BadRequestException(['email must be an email', 'name is too long']),
        context,
      );

      expect(problem).toMatchObject({
        status: 400,
        detail: 'email must be an email; name is too long',
      });
      expect(problem).not.toHaveProperty('errors');
    });

    it('returns grouped validation messages as errors', () => {
      // ValidationPipe with errorFormat: 'grouped' produces this shape
      const problem = toProblemDetails(
        new BadRequestException({
          message: {
            email: ['email must be an email'],
            'address.city': ['city should not be empty'],
          },
          error: 'Bad Request',
          statusCode: 400,
        }),
        context,
      );

      expect(problem).toEqual({
        type: 'about:blank',
        title: 'Bad Request',
        status: 400,
        detail: VALIDATION_FAILED_DETAIL,
        instance: '/auth/sign-up',
        requestId: 'req-123',
        errors: {
          email: ['email must be an email'],
          'address.city': ['city should not be empty'],
        },
      });
    });

    it('falls back to a generic title for a non-standard status', () => {
      const problem = toProblemDetails(
        new HttpException('Something odd', 599),
        context,
      );

      expect(problem).toMatchObject({ status: 599, title: 'Unknown Error' });
    });
  });

  describe('anything else', () => {
    it('answers 500 without leaking the original message', () => {
      const problem = toProblemDetails(
        new Error('connect ECONNREFUSED postgres://wrapt:hunter2@db'),
        context,
      );

      expect(problem).toEqual({
        type: 'about:blank',
        title: 'Internal Server Error',
        status: 500,
        detail: INTERNAL_ERROR_DETAIL,
        instance: '/auth/sign-up',
        requestId: 'req-123',
      });
      expect(JSON.stringify(problem)).not.toContain('hunter2');
    });

    it('answers 500 when the thrown value is not an Error', () => {
      const problem = toProblemDetails('boom', context);

      expect(problem).toMatchObject({ status: 500 });
      expect(JSON.stringify(problem)).not.toContain('boom');
    });
  });
});
