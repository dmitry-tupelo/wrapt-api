import { readFile } from 'node:fs/promises';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { SESSION_COOKIE } from '../src/setup-swagger.js';
import { createTestApp, type TestApp } from './utils/create-test-app.js';

type Schema = {
  type?: string;
  required?: string[];
  properties?: Record<string, Schema>;
  minimum?: number;
  maximum?: number;
  nullable?: boolean;
  $ref?: string;
  enum?: unknown[];
  allOf?: Schema[];
  items?: Schema;
  pattern?: string;
  additionalProperties?: Schema;
};

type OpenApiDocument = {
  paths: Record<
    string,
    Record<
      string,
      {
        responses: Record<
          string,
          {
            description?: string;
            content?: Record<string, { schema: Schema }>;
          }
        >;
        security?: Record<string, string[]>[];
      }
    >
  >;
  components: {
    schemas: Record<string, Schema>;
    securitySchemes: Record<string, { type: string; in: string; name: string }>;
  };
};

describe('API docs (e2e)', () => {
  let testApp: TestApp;
  let app: INestApplication<App>;
  let document: OpenApiDocument;

  beforeAll(async () => {
    testApp = await createTestApp({ swagger: true });
    app = testApp.app;
    const res = await request(app.getHttpServer())
      .get('/docs/json')
      .expect(200);
    document = res.body as OpenApiDocument;
  });

  afterAll(async () => {
    await testApp?.close();
  });

  // The frontend generates its client from the committed file, so it must not
  // fall behind the code. On failure: `npm run openapi` and commit the result.
  it('matches the committed openapi.json', async () => {
    const committed: unknown = JSON.parse(
      await readFile(new URL('../openapi.json', import.meta.url), 'utf8'),
    );

    expect(document).toEqual(committed);
  });

  it('serves Swagger UI at /docs', () => {
    return request(app.getHttpServer())
      .get('/docs')
      .expect(200)
      .expect('content-type', /html/);
  });

  it('keeps the version prefix in paths', () => {
    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining([
        '/v1/auth/sign-in',
        '/v1/wishlists',
        '/v1/wishlists/{wishlistId}/gifts/{giftId}',
      ]),
    );
  });

  // Without plugin metadata these schemas come out empty.
  it('describes request bodies from the DTOs', () => {
    const createGift = document.components.schemas.CreateGiftDto;

    expect(createGift.required).toEqual(['title']);
    expect(createGift.properties?.quantity).toMatchObject({
      minimum: 1,
      maximum: 99,
    });
  });

  // The plugin takes enums from union types in whatever order TypeScript
  // keeps them; the explicit @ApiProperty({ enum }) pins the order.
  it('lists enum values in a stable order, as shared schemas', () => {
    const { schemas } = document.components;

    expect(schemas.Priority).toMatchObject({ enum: [1, 2, 3] });
    expect(schemas.Visibility).toMatchObject({
      enum: ['private', 'link', 'public'],
    });
    expect(schemas.Occasion).toMatchObject({
      enum: ['birthday', 'wedding', 'newYear', 'other'],
    });
    // A $ref, possibly inside allOf next to the property's description.
    expect(JSON.stringify(schemas.GiftView.properties?.priority)).toContain(
      '#/components/schemas/Priority',
    );
  });

  it('describes responses with their own schemas', () => {
    const created =
      document.paths['/v1/wishlists/{wishlistId}/gifts'].post.responses['201'];
    expect(created.content?.['application/json'].schema.$ref).toBe(
      '#/components/schemas/GiftView',
    );

    const price = document.components.schemas.GiftView.properties?.price;
    expect(price?.nullable).toBe(true);
    expect(JSON.stringify(price)).toContain('#/components/schemas/PriceView');
  });

  describe('errors', () => {
    const problem = { $ref: '#/components/schemas/ProblemDetailsView' };

    // The statuses a route documents, each with a problem+json body.
    function errorStatuses(path: string, method: string): string[] {
      const { responses } = document.paths[path][method];
      return Object.entries(responses)
        .filter(([status]) => Number(status) >= 400)
        .map(([status, response]) => {
          expect(response.content).toEqual({
            'application/problem+json': { schema: problem },
          });
          return status;
        })
        .sort();
    }

    it('describes the problem details body', () => {
      const schema = document.components.schemas.ProblemDetailsView;

      expect(schema.required?.sort()).toEqual(
        ['instance', 'requestId', 'status', 'title', 'type'].sort(),
      );
      expect(schema.properties?.errors).toMatchObject({
        type: 'object',
        additionalProperties: { type: 'array', items: { type: 'string' } },
      });
    });

    it('documents the errors each route can return', () => {
      expect(errorStatuses('/v1/auth/sign-up', 'post')).toEqual([
        '400',
        '403',
        '409',
        '500',
      ]);
      expect(errorStatuses('/v1/auth/sign-in', 'post')).toEqual([
        '400',
        '401',
        '403',
        '500',
      ]);
      expect(errorStatuses('/v1/wishlists', 'get')).toEqual(['401', '500']);
      expect(
        errorStatuses('/v1/wishlists/{wishlistId}/gifts/{giftId}', 'patch'),
      ).toEqual(['400', '401', '403', '404', '500']);
    });

    it('keeps route-specific descriptions', () => {
      const { responses } = document.paths['/v1/auth/sign-in'].post;

      expect(responses['401'].description).toBe('Wrong email or password');
    });
  });

  it('describes the price amount format', () => {
    const amount = document.components.schemas.PriceDto.properties?.amount;

    expect(amount?.pattern).toBe('^(0|[1-9]\\d{0,9})(\\.\\d{1,2})?$');
  });

  it('describes the session cookie and the routes that need it', () => {
    expect(document.components.securitySchemes.cookie).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
      name: SESSION_COOKIE,
    });
    expect(document.paths['/v1/wishlists'].get.security).toEqual([
      { cookie: [] },
    ]);
    expect(document.paths['/v1/auth/sign-in'].post.security).toBeUndefined();
  });
});
