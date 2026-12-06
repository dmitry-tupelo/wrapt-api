import { PasswordHasher } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { App } from 'supertest/types.js';
import { startTestDatabase } from './test-database.js';

// The web app: another origin than the API, but trusted with the session cookie.
export const TRUSTED_ORIGIN = 'https://wrapt.app';

export type TestApp = {
  app: INestApplication<App>;
  database: StartedPostgreSqlContainer;
  /** Closes the app, then stops the database it was connected to. */
  close: () => Promise<void>;
};

/**
 * Starts a throwaway Postgres and the whole API on top of it, set up the same
 * way as in main.ts. One per spec file: the container is the slow part.
 * `swagger` adds the API docs, as SWAGGER_ENABLED does in main.ts.
 */
export async function createTestApp(
  options: { swagger?: boolean } = {},
): Promise<TestApp> {
  const database = await startTestDatabase();

  try {
    // Set here, not taken from .env or CI, so CSRF tests know the trusted list.
    process.env.TRUSTED_ORIGINS = TRUSTED_ORIGIN;
    // Imported only after the test database is up: ConfigModule.forRoot() reads
    // process.env when app.module.ts is evaluated, so a static import at the top
    // would capture the local .env database instead of the container.
    const { AppModule } = await import('../../src/app.module.js');
    const { setupApp } = await import('../../src/setup-app.js');
    const { setupSwagger } = await import('../../src/setup-swagger.js');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // The default scrypt cost (~0.3 s and 128 MiB per hash) only slows tests down.
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();

    const app = moduleRef.createNestApplication<INestApplication<App>>();
    // The same setup as main.ts, so the tests run the app as it runs in production.
    setupApp(app);
    if (options.swagger) await setupSwagger(app);
    await app.init();

    return {
      app,
      database,
      close: async () => {
        // The app first: closing it ends its database connections, which the
        // container would otherwise cut from under it.
        await app.close();
        await database.stop();
      },
    };
  } catch (error) {
    // The app did not start: do not leave the container running.
    await database.stop();
    throw error;
  }
}
