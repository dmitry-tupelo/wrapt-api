import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SessionAuth } from './session-auth.provider.js';
import { Session } from './session.entity.js';
import { TypeOrmSessionStore } from './typeorm-session.store.js';

@Module({
  imports: [UsersModule, TypeOrmModule.forFeature([Session])],
  controllers: [AuthController],
  providers: [AuthService, SessionAuth, TypeOrmSessionStore],
})
export class AuthModule {}
