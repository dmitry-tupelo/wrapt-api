import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Controller, Get, Param } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity } from '@nestjs/swagger';
import { ApiProblemResponses } from '../errors/api-problem-responses.js';
import { UserView } from '../users/user.view.js';
import { ParseShareTokenPipe } from '../wishlists/parse-share-token.pipe.js';
import { SharedWishlistsService } from './shared-wishlists.service.js';

// Optional, not @Public(): on a @Public() route the providers never run, so a
// signed-in friend would come through as a guest and never see their own
// reservation. A missing or stale session cookie still counts as a guest.
@Authenticate({ optional: true })
@Controller('shared')
export class SharedWishlistsController {
  constructor(private readonly sharedWishlists: SharedWishlistsService) {}

  @Get(':token')
  @ApiOperation({
    description:
      'Opens a list by its share link. Works without a session; ' +
      'with one, each gift also shows your own reservation.',
  })
  // Session cookie or nothing: the empty requirement marks the cookie optional.
  @ApiCookieAuth()
  @ApiSecurity({})
  @ApiProblemResponses(400, 404)
  getSharedWishlist(
    @CurrentUser() user: UserView | null,
    @Param('token', ParseShareTokenPipe) token: string,
  ) {
    return this.sharedWishlists.findByToken(token, user);
  }
}
