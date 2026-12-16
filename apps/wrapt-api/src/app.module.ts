import { createLoggerParams } from '@app/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggerModule } from 'nestjs-pino';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { ApiEnv, apiEnvSchema } from './config/env.js';
import { createTypeOrmOptions } from './database/typeorm.options.js';
import { ProblemDetailsFilter } from './errors/problem-details.filter.js';
import { GiftsModule } from './gifts/gifts.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';
import { redactShareToken } from './shared-wishlists/redact-share-token.js';
import { SharedWishlistsModule } from './shared-wishlists/shared-wishlists.module.js';
import { UsersModule } from './users/users.module.js';
import { WishlistsModule } from './wishlists/wishlists.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: apiEnvSchema,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) =>
        createLoggerParams(
          {
            NODE_ENV: config.get('NODE_ENV', { infer: true }),
            LOG_LEVEL: config.get('LOG_LEVEL', { infer: true }),
          },
          { redactUrl: redactShareToken },
        ),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => ({
        ...createTypeOrmOptions({
          POSTGRES_DB: config.get('POSTGRES_DB', { infer: true }),
          POSTGRES_HOST: config.get('POSTGRES_HOST', { infer: true }),
          POSTGRES_PORT: config.get('POSTGRES_PORT', { infer: true }),
          POSTGRES_USER: config.get('POSTGRES_USER', { infer: true }),
          POSTGRES_PASSWORD: config.get('POSTGRES_PASSWORD', { infer: true }),
        }),
        // Nest-only option: register every entity from TypeOrmModule.forFeature()
        autoLoadEntities: true,
      }),
    }),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnv, true>) => ({
        session: {
          trustedOrigins: config.get('TRUSTED_ORIGINS', { infer: true }),
        },
      }),
    }),
    AuthModule,
    UsersModule,
    WishlistsModule,
    GiftsModule,
    SharedWishlistsModule,
    ReservationsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        errorFormat: 'grouped',
      }),
    },
    {
      provide: APP_FILTER,
      useClass: ProblemDetailsFilter,
    },
  ],
})
export class AppModule {}
