import { CurrentUser } from '@nestjs/authentication';
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation } from '@nestjs/swagger';
import {
  ApiProblemResponse,
  ApiProblemResponses,
} from '../errors/api-problem-responses.js';
import { UserView } from '../users/user.view.js';
import { ParseShareTokenPipe } from '../wishlists/parse-share-token.pipe.js';
import { ReservationsService } from './reservations.service.js';

@ApiCookieAuth()
// Every route here needs a session: reading by link is open, reserving is not
@ApiProblemResponses(401)
@Controller()
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post('shared/:token/gifts/:giftId/reservations')
  @ApiOperation({
    description:
      'Reserves one piece of a gift in a list shared by link. ' +
      'A gift takes as many reservations as its `quantity`, one per person. ' +
      'Lists with `public` visibility take no reservations.',
  })
  @ApiProblemResponses(400)
  @ApiProblemResponse(
    403,
    'The gift is in your own list (`code: own_gift`), ' +
      'or the request came from an untrusted origin',
  )
  @ApiProblemResponse(
    404,
    'The link does not open a list that takes reservations, ' +
      'or the gift is not in that list',
  )
  @ApiProblemResponse(
    409,
    'You have already reserved this gift (`code: already_reserved`), ' +
      'or every piece of it is reserved (`code: gift_fully_reserved`)',
  )
  createReservation(
    @CurrentUser() user: UserView,
    @Param('token', ParseShareTokenPipe) shareToken: string,
    @Param('giftId', new ParseUUIDPipe({ version: 7 })) giftId: string,
  ) {
    return this.reservationsService.reserveGift(user.id, shareToken, giftId);
  }

  @Delete('reservations/:id')
  @ApiProblemResponses(400, 403, 404)
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteReservation(
    @CurrentUser() user: UserView,
    @Param('id', new ParseUUIDPipe({ version: 7 })) id: string,
  ) {
    return this.reservationsService.cancel(user.id, id);
  }

  @Get('reservations')
  @ApiOperation({ description: 'Your reservations, newest first.' })
  findMyReservations(@CurrentUser() user: UserView) {
    return this.reservationsService.findMine(user.id);
  }
}
