import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from './user.entity.js';

export type UserView = { id: string; email: string; createdAt: Date };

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
      return { id: user.id, email: user.email, createdAt: user.createdAt };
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
}
