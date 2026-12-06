import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ApiEnv } from './config/env.js';
import { setupApp } from './setup-app.js';
import { setupSwagger } from './setup-swagger.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get<ConfigService<ApiEnv, true>>(ConfigService);
  const port = config.get('PORT', { infer: true });

  app.useLogger(app.get(Logger));
  setupApp(app);
  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    await setupSwagger(app);
  }
  await app.listen(port);
}
await bootstrap();
