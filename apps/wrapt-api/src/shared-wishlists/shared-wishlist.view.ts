import { PickType } from '@nestjs/swagger';
import { GiftView } from '../gifts/gift.view.js';
import { WishlistView } from '../wishlists/wishlist.view.js';

// What a guest with a share link sees. PickType, not OmitType: a field added
// to WishlistView later stays hidden from guests until it is picked here.
export class SharedWishlistView extends PickType(WishlistView, [
  'title',
  'description',
  'occasion',
  'eventDate',
] as const) {
  gifts!: GiftView[];
}
