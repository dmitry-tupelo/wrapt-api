import { Public } from '@nestjs/authentication';
import { Controller, Get, Param } from '@nestjs/common';
import { ApiProblemResponses } from '../errors/api-problem-responses.js';
import { ParseShareTokenPipe } from '../wishlists/parse-share-token.pipe.js';
import { SharedWishlistsService } from './shared-wishlists.service.js';

@Public()
@Controller('shared')
export class SharedWishlistsController {
  constructor(private readonly sharedWishlists: SharedWishlistsService) {}

  @Get(':token')
  @ApiProblemResponses(400, 404)
  getSharedWishlist(@Param('token', ParseShareTokenPipe) token: string) {
    return this.sharedWishlists.findByToken(token);
  }
}
