import { PickType } from '@nestjs/swagger';
import { WishlistView } from '../wishlists/wishlist.view.js';
import { SharedGiftView } from './shared-gift.view.js';

// What a guest with a share link sees. PickType, not OmitType: a field added
// to WishlistView later stays hidden from guests until it is picked here.
export class SharedWishlistView extends PickType(WishlistView, [
  'title',
  'description',
  'occasion',
  'eventDate',
] as const) {
  gifts!: SharedGiftView[];
}
