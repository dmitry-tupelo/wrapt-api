import {
  AuthenticationStorage,
  SessionRecord,
  SessionStore,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, QueryDeepPartialEntity, Repository } from 'typeorm';
import { Session } from './session.entity.js';

function toSession(session: Session): SessionRecord {
  return {
    id: session.id,
    userId: session.userId,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    lastActiveAt: session.lastActiveAt,
    mfa: session.mfa ?? undefined,
    metadata: session.metadata ?? undefined,
  };
}
@Injectable()
export class TypeOrmSessionStore implements SessionStore {
  constructor(
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    private readonly storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }
  async getSession(id: string): Promise<SessionRecord | undefined> {
    const row = await this.sessions.findOneBy({ id });
    return row ? toSession(row) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.sessions.delete({
      userId: record.userId,
      expiresAt: LessThan(record.createdAt),
    });
    await this.sessions.insert({
      ...record,
      // TypeORM's insert typing can't express Record<string, unknown> for a jsonb column
      metadata: record.metadata as
        QueryDeepPartialEntity<Record<string, unknown>> | undefined,
    });
  }
  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.sessions.update(
      { id, lastActiveAt: LessThan(lastActiveAt) },
      { lastActiveAt },
    );
  }
  async deleteSession(id: string): Promise<boolean> {
    const result = await this.sessions.delete({ id });
    return (result.affected ?? 0) > 0;
  }
  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.sessions.findBy({ userId });
    return rows.map((item) => toSession(item));
  }
  async deleteUserSessions(userId: string): Promise<void> {
    await this.sessions.delete({ userId });
  }
}
