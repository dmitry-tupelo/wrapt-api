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
import { ApiCookieAuth, ApiOperation } from '@nestjs/swagger';
import { ApiProblemResponses } from '../errors/api-problem-responses.js';
import { UserView } from '../users/user.view.js';
import { CreateWishlistDto } from './dto/create-wishlist.dto.js';
import { UpdateWishlistDto } from './dto/update-wishlist.dto.js';
import { WishlistsService } from './wishlists.service.js';

@ApiCookieAuth()
// Every route here needs a session
@ApiProblemResponses(401)
@Controller('wishlists')
export class WishlistsController {
  constructor(private readonly wishlistsService: WishlistsService) {}

  @Post()
  @ApiProblemResponses(400, 403)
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
  @ApiProblemResponses(400, 404)
  getWishlistById(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
  ) {
    return this.wishlistsService.findOne(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({
    description:
      'Changing `visibility` to a different value resets `shareToken` to `null`: ' +
      'the old link stops working, and a new one is created only by ' +
      '`POST /v1/wishlists/{id}/share-link`. ' +
      'Sending the current visibility, or no visibility, keeps the link.',
  })
  @ApiProblemResponses(400, 403, 404)
  updateWishlist(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
    @Body() dto: UpdateWishlistDto,
  ) {
    return this.wishlistsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @ApiProblemResponses(400, 403, 404)
  @HttpCode(HttpStatus.NO_CONTENT)
  removeWishlist(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
  ) {
    return this.wishlistsService.remove(user.id, id);
  }

  @Post(':id/share-link')
  @ApiProblemResponses(400, 403, 404)
  @HttpCode(HttpStatus.OK)
  rotateShareLink(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
  ) {
    return this.wishlistsService.rotateShareLink(user.id, id);
  }

  @Delete(':id/share-link')
  @ApiProblemResponses(400, 403, 404)
  @HttpCode(HttpStatus.NO_CONTENT)
  revokeShareLink(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
  ) {
    return this.wishlistsService.revokeShareLink(user.id, id);
  }
}
