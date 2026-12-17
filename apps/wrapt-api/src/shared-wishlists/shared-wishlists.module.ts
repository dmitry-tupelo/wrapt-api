import { Module } from '@nestjs/common';
import { GiftsModule } from '../gifts/gifts.module.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { WishlistsModule } from '../wishlists/wishlists.module.js';
import { SharedWishlistsController } from './shared-wishlists.controller.js';
import { SharedWishlistsService } from './shared-wishlists.service.js';

@Module({
  imports: [WishlistsModule, GiftsModule, ReservationsModule],
  controllers: [SharedWishlistsController],
  providers: [SharedWishlistsService],
})
export class SharedWishlistsModule {}
