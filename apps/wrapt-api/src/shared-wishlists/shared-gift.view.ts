import { PickType } from '@nestjs/swagger';
import { GiftView } from '../gifts/gift.view.js';
import { MyReservationView } from '../reservations/reservation.view.js';

// What a guest with a share link sees. PickType, not OmitType: a field added
// to GiftView later stays hidden from guests until it is picked here.
export class SharedGiftView extends PickType(GiftView, [
  'id',
  'title',
  'url',
  'description',
  'priority',
  'quantity',
  'price',
  'createdAt',
  'updatedAt',
] as const) {
  /** null - public visibility */
  availableQuantity!: number | null;
  /**
   * Your own reservation of this gift, to cancel it.
   * null - no session, no reservation of yours, or public visibility
   */
  myReservation!: MyReservationView | null;
}
