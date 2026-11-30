import { PasswordHasher } from '@nestjs/authentication';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

const EMAIL = 'masha@example.com';
const PASSWORD = 'correct horse battery';
const HASH = '$scrypt$fake-hash';

describe('AuthService', () => {
  const users = { create: vi.fn() };
  const passwordHasher = { hash: vi.fn() };
  let service: AuthService;

  beforeEach(async () => {
    vi.resetAllMocks();
    passwordHasher.hash.mockResolvedValue(HASH);

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: PasswordHasher, useValue: passwordHasher },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  describe('signUp', () => {
    it('hashes the password and creates the user with the hash, never the password', async () => {
      const created = {
        id: '01a22e0e-7f79-77f5-a89a-64e31096a4f0',
        email: EMAIL,
        createdAt: new Date('2026-11-30T12:00:00Z'),
      };
      users.create.mockResolvedValue(created);

      const result = await service.signUp({ email: EMAIL, password: PASSWORD });

      expect(passwordHasher.hash).toHaveBeenCalledWith(PASSWORD);
      expect(users.create).toHaveBeenCalledWith(EMAIL, HASH);
      expect(result).toEqual(created);
    });

    it('lets a taken email surface as 409 Conflict', async () => {
      const conflict = new ConflictException('Email is already registered');
      users.create.mockRejectedValue(conflict);

      await expect(
        service.signUp({ email: EMAIL, password: PASSWORD }),
      ).rejects.toBe(conflict);
    });
  });
});
