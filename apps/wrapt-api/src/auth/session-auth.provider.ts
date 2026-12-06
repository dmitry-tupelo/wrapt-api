import {
  AuthenticationRegistry,
  SessionCookieProvider,
  SessionRecord,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
import { UserView } from '../users/user.view.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UserView;
  }
}

@Injectable()
export class SessionAuth extends SessionCookieProvider<UserView> {
  constructor(
    private readonly users: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate(session: SessionRecord) {
    return await this.users.findUserById(session.userId);
  }
}
