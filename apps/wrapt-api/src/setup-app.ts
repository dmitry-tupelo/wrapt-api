import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export function setupApp(app: INestApplication): INestApplication {
  const config = app.get(ConfigService);

  app.enableCsrfProtection({ trustedOrigins: config.get('TRUSTED_ORIGINS') });
  return app;
}
