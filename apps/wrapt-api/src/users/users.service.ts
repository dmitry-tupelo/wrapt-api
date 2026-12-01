import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from './user.entity.js';

export type UserView = { id: string; email: string; createdAt: Date };

export type UserCredentials = { user: UserView; passwordHash: string };

function toView(user: User): UserView {
  return { id: user.id, email: user.email, createdAt: user.createdAt };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async create(email: string, passwordHash: string): Promise<UserView> {
    try {
      const user = await this.users.save(
        this.users.create({ email, passwordHash }),
      );
      return toView(user);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    const row = await this.users.findOneBy({ email });
    if (!row) return null;

    return {
      user: toView(row),
      passwordHash: row.passwordHash,
    };
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.users.update({ id }, { passwordHash });
  }

  async findUserById(id: string): Promise<UserView | null> {
    const row = await this.users.findOneBy({ id });
    if (!row) return null;
    return toView(row);
  }
}
