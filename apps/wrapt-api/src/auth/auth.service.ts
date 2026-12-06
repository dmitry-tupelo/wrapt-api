import { PasswordHasher } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import { UserView } from '../users/user.view.js';
import { SignInDto } from './dto/sign-in.dto.js';
import { SignUpDto } from './dto/sign-up.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async signUp(dto: SignUpDto): Promise<UserView> {
    const { email, password } = dto;
    const hashedPassword = await this.passwordHasher.hash(password);
    const createdUser = await this.users.create(email, hashedPassword);

    return createdUser;
  }

  async signIn(dto: SignInDto): Promise<UserView | null> {
    const { email, password } = dto;

    const userByEmail = await this.users.findCredentialsByEmail(email);
    const isOk = await this.passwordHasher.verify(
      password,
      userByEmail?.passwordHash,
    );

    if (!userByEmail || !isOk) return null;

    const isNeedsRehash = this.passwordHasher.needsRehash(
      userByEmail.passwordHash,
    );

    if (isNeedsRehash) {
      const hashedPassword = await this.passwordHasher.hash(password);
      await this.users.updatePasswordHash(userByEmail.user.id, hashedPassword);
    }

    return userByEmail.user;
  }
}
