import {
  AuthenticationRegistry,
  SessionRecord,
  SessionService,
} from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { UsersService } from '../users/users.service.js';
import { SessionAuth } from './session-auth.provider.js';

const USER = {
  id: '01a22e0e-7f79-77f5-a89a-64e31096a4f0',
  email: 'masha@example.com',
  createdAt: new Date('2026-11-30T12:00:00Z'),
};

// Deliberately different from USER.id: the session's own id must never be
// used to look up the user.
const SESSION: SessionRecord = {
  id: 'sha256-of-the-cookie-token',
  userId: USER.id,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  lastActiveAt: new Date('2026-12-01T10:00:00Z'),
  expiresAt: new Date('2026-12-15T10:00:00Z'),
};

describe('SessionAuth', () => {
  const users = { findUserById: vi.fn() };
  const registry = { registerProvider: vi.fn() };
  let provider: SessionAuth;

  beforeEach(async () => {
    vi.resetAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        SessionAuth,
        { provide: UsersService, useValue: users },
        { provide: AuthenticationRegistry, useValue: registry },
        // The base class injects it to read cookies; validate() never touches it.
        { provide: SessionService, useValue: {} },
      ],
    }).compile();

    provider = moduleRef.get(SessionAuth);
  });

  it('registers itself with the guard, or sessions would never be checked', () => {
    expect(registry.registerProvider).toHaveBeenCalledWith(provider);
  });

  it('loads the user by the session userId, not the session id', async () => {
    users.findUserById.mockResolvedValue(USER);

    await expect(provider.validate(SESSION)).resolves.toEqual(USER);
    expect(users.findUserById).toHaveBeenCalledWith(USER.id);
  });

  it('returns null for a deleted user, which ends the session', async () => {
    users.findUserById.mockResolvedValue(null);

    await expect(provider.validate(SESSION)).resolves.toBeNull();
  });
});
