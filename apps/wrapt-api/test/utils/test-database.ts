import { execFileSync } from 'node:child_process';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';

// Same image as compose.yml, so tests run against the Postgres version used locally.
const POSTGRES_IMAGE = 'postgres:18.7';

/**
 * Starts a throwaway Postgres in Docker, points the app's POSTGRES_* env at it
 * and applies migrations with the same CLI that is used in development.
 * Call it before the Nest app is created: ConfigModule reads process.env at startup,
 * and values from the environment take precedence over .env.
 */
export async function startTestDatabase(): Promise<StartedPostgreSqlContainer> {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();

  Object.assign(process.env, {
    POSTGRES_HOST: container.getHost(),
    POSTGRES_PORT: String(container.getPort()),
    POSTGRES_DB: container.getDatabase(),
    POSTGRES_USER: container.getUsername(),
    POSTGRES_PASSWORD: container.getPassword(),
  });

  try {
    execFileSync('npm', ['run', '--silent', 'migration:run'], {
      env: process.env,
      encoding: 'utf8',
      stdio: 'pipe',
    });
  } catch (error) {
    await container.stop();
    const output = (error as { stdout?: string; stderr?: string }) ?? {};
    throw new Error(
      `Migrations failed on the test database:\n${output.stdout ?? ''}${output.stderr ?? ''}`,
      { cause: error },
    );
  }

  return container;
}
