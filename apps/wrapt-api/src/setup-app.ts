import {
  INestApplication,
  VersioningOptions,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Shared with the OpenAPI export, which builds the document without setupApp().
export const API_VERSIONING: VersioningOptions = {
  type: VersioningType.URI,
  defaultVersion: '1',
};

export function setupApp(app: INestApplication): INestApplication {
  const config = app.get(ConfigService);

  app.enableCsrfProtection({ trustedOrigins: config.get('TRUSTED_ORIGINS') });
  app.enableVersioning(API_VERSIONING);
  return app;
}
