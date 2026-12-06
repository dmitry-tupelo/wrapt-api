import { CurrentUser } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiCookieAuth } from '@nestjs/swagger';
import { UserView } from '../users/user.view.js';
import { CreateWishlistDto } from './dto/create-wishlist.dto.js';
import { UpdateWishlistDto } from './dto/update-wishlist.dto.js';
import { WishlistsService } from './wishlists.service.js';

@ApiCookieAuth()
@Controller('wishlists')
export class WishlistsController {
  constructor(private readonly wishlistsService: WishlistsService) {}

  @Post()
  createWishlist(
    @CurrentUser() user: UserView,
    @Body() dto: CreateWishlistDto,
  ) {
    return this.wishlistsService.create(user.id, dto);
  }

  @Get()
  getWishlists(@CurrentUser() user: UserView) {
    return this.wishlistsService.findAllByOwner(user.id);
  }

  @Get(':id')
  getWishlistById(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
  ) {
    return this.wishlistsService.findOne(user.id, id);
  }

  @Patch(':id')
  updateWishlist(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
    @Body() dto: UpdateWishlistDto,
  ) {
    return this.wishlistsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeWishlist(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
  ) {
    return this.wishlistsService.remove(user.id, id);
  }
}
