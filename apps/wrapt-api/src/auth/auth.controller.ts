import { CurrentUser, Public, SignInService } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiCookieAuth } from '@nestjs/swagger';
import { UserView } from '../users/user.view.js';
import { AuthService } from './auth.service.js';
import { SignInDto } from './dto/sign-in.dto.js';
import { SignUpDto } from './dto/sign-up.dto.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
  ) {}

  @Public()
  @Post('sign-up')
  signUp(@Body() dto: SignUpDto) {
    return this.authService.signUp(dto);
  }

  @Public()
  @Post('sign-in')
  @HttpCode(200)
  async signIn(@Body() dto: SignInDto) {
    const user = await this.authService.signIn(dto);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    await this.signInService.signIn(user.id, { method: 'password' });
    return user;
  }

  @ApiCookieAuth()
  @Get('me')
  me(@CurrentUser() user: UserView) {
    return user;
  }

  @ApiCookieAuth()
  @Post('sign-out')
  @HttpCode(204)
  async signOut(): Promise<void> {
    await this.signInService.signOut();
  }

  @ApiCookieAuth()
  @Post('sign-out-all')
  @HttpCode(204)
  async signOutAll(@CurrentUser() user: UserView): Promise<void> {
    await this.signInService.signOutEverywhere(user.id);
  }
}
