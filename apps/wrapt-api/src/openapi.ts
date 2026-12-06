import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';

/**
 * Writes the OpenAPI document to the file given as the first argument
 * (`npm run openapi`), without a database or a listening server.
 *
 * A separate rspack entry, not a tsx script: the document is built from
 * decorator metadata (parameter types of the handlers), which esbuild-based
 * runners like tsx do not emit.
 */
async function exportOpenApi(outFile: string): Promise<void> {
  // ConfigModule.forRoot() validates the environment when app.module.ts is
  // evaluated. In preview mode nothing connects to Postgres, so placeholders
  // are enough where the variables are not set.
  for (const name of ['POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD']) {
    process.env[name] ??= 'unused';
  }
  const { AppModule } = await import('./app.module.js');
  const { API_VERSIONING } = await import('./setup-app.js');
  const { createOpenApiDocument } = await import('./setup-swagger.js');

  // preview: resolves modules and controllers, but creates no providers,
  // so no database connection and no other side effects.
  const app = await NestFactory.create(AppModule, {
    preview: true,
    logger: ['error'],
  });
  app.enableVersioning(API_VERSIONING);
  const document = await createOpenApiDocument(app);
  await app.close();

  await writeFile(outFile, `${JSON.stringify(document, null, 2)}\n`);
}

const outFile = process.argv[2];
if (!outFile) {
  console.error('Usage: node dist/apps/wrapt-api/openapi.js <out-file>');
  process.exit(1);
}
await exportOpenApi(outFile);
