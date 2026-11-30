import { PasswordHasher } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { UsersService, UserView } from '../users/users.service.js';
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
}
