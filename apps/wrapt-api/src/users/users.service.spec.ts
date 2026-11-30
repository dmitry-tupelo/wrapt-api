import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { User } from './user.entity.js';
import { UsersService } from './users.service.js';

const EMAIL = 'masha@example.com';
const PASSWORD_HASH = '$scrypt$fake-hash';

// The shape pg gives TypeORM: an Error with the SQLSTATE in `code`.
function queryFailed(code: string): QueryFailedError {
  const driverError = Object.assign(new Error('database error'), { code });
  return new QueryFailedError('INSERT INTO "users" ...', [], driverError);
}

describe('UsersService', () => {
  // Only what UsersService calls; create() builds an entity, save() is the insert.
  const repository = { create: vi.fn(), save: vi.fn() };
  let service: UsersService;

  beforeEach(async () => {
    vi.resetAllMocks();
    repository.create.mockImplementation((data: Partial<User>) => data);

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: repository },
      ],
    }).compile();

    service = moduleRef.get(UsersService);
  });

  describe('create', () => {
    it('saves the email and hash it was given and returns the user without the hash', async () => {
      const createdAt = new Date('2026-11-30T12:00:00Z');
      repository.save.mockImplementation((data: Partial<User>) =>
        Promise.resolve({
          ...data,
          id: '01a22e0e-7f79-77f5-a89a-64e31096a4f0',
          createdAt,
          updatedAt: createdAt,
        }),
      );

      const user = await service.create(EMAIL, PASSWORD_HASH);

      expect(repository.save).toHaveBeenCalledWith({
        email: EMAIL,
        passwordHash: PASSWORD_HASH,
      });
      expect(user).toEqual({
        id: '01a22e0e-7f79-77f5-a89a-64e31096a4f0',
        email: EMAIL,
        createdAt,
      });
    });

    it('turns a unique violation (23505) into 409 Conflict', async () => {
      repository.save.mockRejectedValue(queryFailed('23505'));

      await expect(service.create(EMAIL, PASSWORD_HASH)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('rethrows other database errors unchanged instead of answering 409', async () => {
      // 23503 is a foreign key violation: a real bug, so it must stay a 500.
      const failure = queryFailed('23503');
      repository.save.mockRejectedValue(failure);

      await expect(service.create(EMAIL, PASSWORD_HASH)).rejects.toBe(failure);
    });

    it('rethrows errors that do not come from a query unchanged', async () => {
      const failure = new Error('Connection terminated unexpectedly');
      repository.save.mockRejectedValue(failure);

      await expect(service.create(EMAIL, PASSWORD_HASH)).rejects.toBe(failure);
    });
  });
});
