import { randomUUID } from 'node:crypto';
import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { DataSource, type Repository } from 'typeorm';
import { Session } from '../src/auth/session.entity.js';
import { TypeOrmSessionStore } from '../src/auth/typeorm-session.store.js';
import { createTypeOrmOptions } from '../src/database/typeorm.options.js';
import { User } from '../src/users/user.entity.js';
import { startTestDatabase } from './utils/test-database.js';

/**
 * The package's contract cases use made-up user ids (`user-<uuid>`), while
 * sessions.user_id is a uuid with a foreign key to users. This wrapper gives
 * every made-up id a real user row and translates ids on the way in and out;
 * every other call goes to the store under test unchanged.
 */
function withRealUsers(
  store: SessionStore,
  users: Repository<User>,
): SessionStore {
  const realIds = new Map<string, Promise<string>>();
  const contractIds = new Map<string, string>();

  // Memoized as a promise: concurrent calls for one user share one insert.
  const realId = (contractId: string): Promise<string> => {
    let pending = realIds.get(contractId);
    if (!pending) {
      const id = randomUUID();
      contractIds.set(id, contractId);
      pending = users
        .insert({ id, email: `${id}@example.test`, passwordHash: 'unused' })
        .then(() => id);
      realIds.set(contractId, pending);
    }
    return pending;
  };

  const toContract = (record: SessionRecord): SessionRecord => ({
    ...record,
    userId: contractIds.get(record.userId) ?? record.userId,
  });

  return {
    async createSession(record) {
      const userId = await realId(record.userId);
      await store.createSession({ ...record, userId });
    },
    async getSession(id) {
      const record = await store.getSession(id);
      return record && toContract(record);
    },
    touchSession: (id, lastActiveAt) => store.touchSession(id, lastActiveAt),
    deleteSession: (id) => store.deleteSession(id),
    async listUserSessions(userId) {
      const records = await store.listUserSessions(await realId(userId));
      return records.map(toContract);
    },
    async deleteUserSessions(userId) {
      await store.deleteUserSessions(await realId(userId));
    },
  };
}

describe('TypeOrmSessionStore (contract)', () => {
  let database: StartedPostgreSqlContainer;
  let dataSource: DataSource;

  beforeAll(async () => {
    database = await startTestDatabase();
    // The app's connection options, with the entities listed explicitly:
    // data-source.ts finds them by a *.entity.ts glob, and files TypeORM
    // imports by itself bypass Vitest's TypeScript transform.
    dataSource = new DataSource({
      ...createTypeOrmOptions({
        POSTGRES_HOST: database.getHost(),
        POSTGRES_PORT: database.getPort(),
        POSTGRES_DB: database.getDatabase(),
        POSTGRES_USER: database.getUsername(),
        POSTGRES_PASSWORD: database.getPassword(),
      }),
      entities: [User, Session],
    });
    await dataSource.initialize();
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
    await database?.stop();
  });

  // The package's own checks for any SessionStore: round-trips, null vs
  // undefined, touch never moving back or resurrecting a session, and the
  // concurrent cases (parallel deletes, sign-out racing a request or a
  // rotation). TypeORM's connection pool lets those calls really race.
  const cases = authenticationStoreContract(
    () => {
      const store = new TypeOrmSessionStore(
        dataSource.getRepository(Session),
        // A storage of its own: the store registers itself in its constructor.
        new AuthenticationStorage(),
      );
      return {
        sessions: withRealUsers(store, dataSource.getRepository(User)),
      };
    },
    { contracts: ['sessions'], concurrent: true },
  );

  it.each(cases.map((c) => [c.name, c] as const))('%s', async (_name, c) => {
    await c.run();
  });

  // The contract allows a store that never prunes ("gone, or still past its
  // expiry"); this one does, and this case fails without it.
  it("createSession() deletes the user's sessions past their absolute expiry", async () => {
    const store = new TypeOrmSessionStore(
      dataSource.getRepository(Session),
      new AuthenticationStorage(),
    );
    const user = await dataSource.getRepository(User).save({
      email: `${randomUUID()}@example.test`,
      passwordHash: 'unused',
    });
    const at = (minutes: number) => new Date(Date.UTC(2026, 0, 1, 12, minutes));
    const session = (overrides: Partial<SessionRecord>): SessionRecord => ({
      id: randomUUID(),
      userId: user.id,
      createdAt: at(0),
      lastActiveAt: at(0),
      expiresAt: at(60),
      ...overrides,
    });
    // Idle since it was created, but still within its absolute expiry.
    const idle = session({ expiresAt: at(60) });
    const expired = session({ expiresAt: at(5) });
    await store.createSession(idle);
    await store.createSession(expired);

    // A new sign-in at 12:10, by the package's clock, not the database's.
    await store.createSession(
      session({ createdAt: at(10), lastActiveAt: at(10) }),
    );

    expect(await store.getSession(expired.id)).toBeUndefined();
    expect(await store.getSession(idle.id)).toEqual(idle);
  });
});
