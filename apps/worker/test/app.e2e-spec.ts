import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { WorkerModule } from './../src/worker.module.js';

describe('WorkerController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [WorkerModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/ (GET) has x-request-id', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('x-request-id', /^[0-9a-f-]{36}$/);
  });

  it('/ (GET) has same x-request-id', () => {
    return request(app.getHttpServer())
      .get('/')
      .set('x-request-id', 'test-123')
      .expect(200)
      .expect('x-request-id', 'test-123');
  });

  it('replaces an unsafe x-request-id', () => {
    return request(app.getHttpServer())
      .get('/')
      .set('x-request-id', 'bad id !')
      .expect(200)
      .expect('x-request-id', /^[0-9a-f-]{36}$/);
  });

  afterEach(async () => {
    await app.close();
  });
});
