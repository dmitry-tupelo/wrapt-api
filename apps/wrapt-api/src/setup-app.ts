import { INestApplication, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export function setupApp(app: INestApplication): INestApplication {
  const config = app.get(ConfigService);

  app.enableCsrfProtection({ trustedOrigins: config.get('TRUSTED_ORIGINS') });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  return app;
}
