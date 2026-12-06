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
import { ApiProblemResponses } from '../errors/api-problem-responses.js';
import { UserView } from '../users/user.view.js';
import { CreateGiftDto } from './dto/create-gift.dto.js';
import { UpdateGiftDto } from './dto/update-gift.dto.js';
import { GiftsService } from './gifts.service.js';

@ApiCookieAuth()
// Every route here needs a session
@ApiProblemResponses(401)
@Controller('wishlists/:wishlistId/gifts')
export class GiftsController {
  constructor(private readonly giftsService: GiftsService) {}

  @Post()
  @ApiProblemResponses(400, 403, 404)
  createGift(
    @CurrentUser() user: UserView,
    @Param('wishlistId', new ParseUUIDPipe({ version: 7 })) wishlistId: string,
    @Body() dto: CreateGiftDto,
  ) {
    return this.giftsService.create(user.id, wishlistId, dto);
  }

  @Get()
  @ApiProblemResponses(400, 404)
  getGifts(
    @CurrentUser() user: UserView,
    @Param('wishlistId', new ParseUUIDPipe({ version: 7 })) wishlistId: string,
  ) {
    return this.giftsService.findAllInWishlist(user.id, wishlistId);
  }

  @Get(':giftId')
  @ApiProblemResponses(400, 404)
  getGiftById(
    @CurrentUser() user: UserView,
    @Param('wishlistId', new ParseUUIDPipe({ version: 7 })) wishlistId: string,
    @Param('giftId', new ParseUUIDPipe({ version: 7 })) giftId: string,
  ) {
    return this.giftsService.findOne(user.id, wishlistId, giftId);
  }

  @Patch(':giftId')
  @ApiProblemResponses(400, 403, 404)
  updateGift(
    @CurrentUser() user: UserView,
    @Param('wishlistId', new ParseUUIDPipe({ version: 7 })) wishlistId: string,
    @Param('giftId', new ParseUUIDPipe({ version: 7 })) giftId: string,
    @Body() dto: UpdateGiftDto,
  ) {
    return this.giftsService.update(user.id, wishlistId, giftId, dto);
  }

  @Delete(':giftId')
  @ApiProblemResponses(400, 403, 404)
  @HttpCode(HttpStatus.NO_CONTENT)
  removeGift(
    @CurrentUser() user: UserView,
    @Param('wishlistId', new ParseUUIDPipe({ version: 7 })) wishlistId: string,
    @Param('giftId', new ParseUUIDPipe({ version: 7 })) giftId: string,
  ) {
    return this.giftsService.remove(user.id, wishlistId, giftId);
  }
}
