import { PasswordHasher } from '@nestjs/authentication';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';

const EMAIL = 'masha@example.com';
const PASSWORD = 'correct horse battery';
const HASH = '$scrypt$fake-hash';
const NEW_HASH = '$scrypt$fresh-params-hash';
const USER = {
  id: '01a22e0e-7f79-77f5-a89a-64e31096a4f0',
  email: EMAIL,
  createdAt: new Date('2026-11-30T12:00:00Z'),
};

describe('AuthService', () => {
  const users = {
    create: vi.fn(),
    findCredentialsByEmail: vi.fn(),
    updatePasswordHash: vi.fn(),
  };
  const passwordHasher = {
    hash: vi.fn(),
    verify: vi.fn(),
    needsRehash: vi.fn(),
  };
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

  describe('signIn', () => {
    const credentials = { email: EMAIL, password: PASSWORD };

    it('still checks the password when the email is unknown, so timing reveals nothing', async () => {
      users.findCredentialsByEmail.mockResolvedValue(null);
      passwordHasher.verify.mockResolvedValue(false);

      const result = await service.signIn(credentials);

      // undefined makes verify() check a dummy hash: same cost as a real one.
      expect(passwordHasher.verify).toHaveBeenCalledWith(PASSWORD, undefined);
      expect(result).toBeNull();
    });

    it('answers a wrong password exactly like an unknown email', async () => {
      users.findCredentialsByEmail.mockResolvedValue(null);
      passwordHasher.verify.mockResolvedValue(false);
      const unknownEmail = await service.signIn(credentials);

      users.findCredentialsByEmail.mockResolvedValue({
        user: USER,
        passwordHash: HASH,
      });
      const wrongPassword = await service.signIn(credentials);

      expect(passwordHasher.verify).toHaveBeenLastCalledWith(PASSWORD, HASH);
      expect(wrongPassword).toEqual(unknownEmail);
    });

    it('returns the user without the hash for the right password', async () => {
      users.findCredentialsByEmail.mockResolvedValue({
        user: USER,
        passwordHash: HASH,
      });
      passwordHasher.verify.mockResolvedValue(true);
      passwordHasher.needsRehash.mockReturnValue(false);

      const result = await service.signIn(credentials);

      expect(result).toEqual(USER);
      expect(users.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('stores a fresh hash, never the password, when the old hash is outdated', async () => {
      users.findCredentialsByEmail.mockResolvedValue({
        user: USER,
        passwordHash: HASH,
      });
      passwordHasher.verify.mockResolvedValue(true);
      passwordHasher.needsRehash.mockReturnValue(true);
      passwordHasher.hash.mockResolvedValue(NEW_HASH);

      const result = await service.signIn(credentials);

      expect(passwordHasher.needsRehash).toHaveBeenCalledWith(HASH);
      expect(passwordHasher.hash).toHaveBeenCalledWith(PASSWORD);
      expect(users.updatePasswordHash).toHaveBeenCalledWith(USER.id, NEW_HASH);
      expect(result).toEqual(USER);
    });

    it('does not rehash on a wrong password, even when the hash is outdated', async () => {
      users.findCredentialsByEmail.mockResolvedValue({
        user: USER,
        passwordHash: HASH,
      });
      passwordHasher.verify.mockResolvedValue(false);
      passwordHasher.needsRehash.mockReturnValue(true);

      const result = await service.signIn(credentials);

      expect(result).toBeNull();
      expect(passwordHasher.hash).not.toHaveBeenCalled();
      expect(users.updatePasswordHash).not.toHaveBeenCalled();
    });
  });
});
