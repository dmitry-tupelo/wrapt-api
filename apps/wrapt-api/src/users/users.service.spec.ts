import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { User } from './user.entity.js';
import { UsersService } from './users.service.js';

const EMAIL = 'masha@example.com';
const PASSWORD_HASH = '$scrypt$fake-hash';
const USER_ID = '01a22e0e-7f79-77f5-a89a-64e31096a4f0';

// The shape pg gives TypeORM: an Error with the SQLSTATE in `code`.
function queryFailed(code: string): QueryFailedError {
  const driverError = Object.assign(new Error('database error'), { code });
  return new QueryFailedError('INSERT INTO "users" ...', [], driverError);
}

describe('UsersService', () => {
  // Only what UsersService calls; create() builds an entity, save() is the insert.
  const repository = {
    create: vi.fn(),
    save: vi.fn(),
    findOneBy: vi.fn(),
    update: vi.fn(),
  };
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

  describe('findCredentialsByEmail', () => {
    it('returns null when no user has this email', async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(service.findCredentialsByEmail(EMAIL)).resolves.toBeNull();
      expect(repository.findOneBy).toHaveBeenCalledWith({ email: EMAIL });
    });

    it('returns the user without the hash, and the hash next to it', async () => {
      const createdAt = new Date('2026-11-30T12:00:00Z');
      repository.findOneBy.mockResolvedValue({
        id: USER_ID,
        email: EMAIL,
        passwordHash: PASSWORD_HASH,
        createdAt,
        updatedAt: createdAt,
      });

      const credentials = await service.findCredentialsByEmail(EMAIL);

      // toEqual fails on extra keys, so a hash leaking into `user` is caught.
      expect(credentials).toEqual({
        user: { id: USER_ID, email: EMAIL, createdAt },
        passwordHash: PASSWORD_HASH,
      });
    });
  });

  describe('findUserById', () => {
    it('returns null when no user has this id', async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(service.findUserById(USER_ID)).resolves.toBeNull();
      expect(repository.findOneBy).toHaveBeenCalledWith({ id: USER_ID });
    });

    it('returns the user without the hash', async () => {
      const createdAt = new Date('2026-11-30T12:00:00Z');
      repository.findOneBy.mockResolvedValue({
        id: USER_ID,
        email: EMAIL,
        passwordHash: PASSWORD_HASH,
        createdAt,
        updatedAt: createdAt,
      });

      // toEqual fails on extra keys, so a leaked passwordHash is caught.
      await expect(service.findUserById(USER_ID)).resolves.toEqual({
        id: USER_ID,
        email: EMAIL,
        createdAt,
      });
    });
  });

  describe('updatePasswordHash', () => {
    it('updates only the row with this id', async () => {
      repository.update.mockResolvedValue({ affected: 1 });

      await service.updatePasswordHash(USER_ID, PASSWORD_HASH);

      // First argument picks the rows, second is what gets written.
      expect(repository.update).toHaveBeenCalledWith(
        { id: USER_ID },
        { passwordHash: PASSWORD_HASH },
      );
    });
  });
});
