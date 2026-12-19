import { PickType } from '@nestjs/swagger';
import { GiftView } from '../gifts/gift.view.js';
import { WishlistView } from '../wishlists/wishlist.view.js';

export class ReservationView {
  id!: string;
  giftId!: string;
  createdAt!: Date;
}

export class MyReservationView {
  id!: string;
  createdAt!: Date;
}

// What a friend needs to recognise and buy the gift
export class ReservationGiftView extends PickType(GiftView, [
  'id',
  'title',
  'url',
  'price',
  'quantity',
]) {}

// Whose occasion and when. No shareToken: after the owner resets the link,
// this response must not hand out the new key.
export class ReservationWishlistView extends PickType(WishlistView, [
  'id',
  'title',
  'occasion',
  'eventDate',
]) {}

export class ReservationListItemView {
  id!: string;
  createdAt!: Date;
  gift!: ReservationGiftView;
  wishlist!: ReservationWishlistView;
}
