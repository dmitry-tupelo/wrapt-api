import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { WorkerEnv } from './config/env.js';
import { WorkerModule } from './worker.module.js';

async function bootstrap() {
  const app = await NestFactory.create(WorkerModule, { bufferLogs: true });
  const config = app.get<ConfigService<WorkerEnv, true>>(ConfigService);
  const port = config.get('WORKER_PORT', { infer: true });

  app.useLogger(app.get(Logger));
  await app.listen(port);
}
await bootstrap();
