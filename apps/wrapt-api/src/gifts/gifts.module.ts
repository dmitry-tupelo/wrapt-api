import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WishlistsModule } from '../wishlists/wishlists.module.js';
import { Gift } from './gift.entity.js';
import { GiftsController } from './gifts.controller.js';
import { GiftsService } from './gifts.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Gift]), WishlistsModule],
  controllers: [GiftsController],
  providers: [GiftsService],
  exports: [GiftsService],
})
export class GiftsModule {}
