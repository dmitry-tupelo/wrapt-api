import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Post } from '@nestjs/common';
import type { UserView } from '../users/users.service.js';
import { CreateWishlistDto } from './dto/create-wishlist.dto.js';
import { WishlistsService } from './wishlists.service.js';

@Controller('wishlists')
export class WishlistsController {
  constructor(private readonly wishlistsService: WishlistsService) {}

  @Post()
  async createWishlist(
    @CurrentUser() user: UserView,
    @Body() dto: CreateWishlistDto,
  ) {
    return this.wishlistsService.create(user.id, dto);
  }
}
