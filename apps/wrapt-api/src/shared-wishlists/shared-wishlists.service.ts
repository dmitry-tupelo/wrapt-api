import { Injectable } from '@nestjs/common';
import { GiftView } from '../gifts/gift.view.js';
import { GiftsService } from '../gifts/gifts.service.js';
import { WishlistView } from '../wishlists/wishlist.view.js';
import { WishlistsService } from '../wishlists/wishlists.service.js';
import { SharedWishlistView } from './shared-wishlist.view.js';

function toSharedWishlistView(
  wishlist: WishlistView,
  gifts: GiftView[],
): SharedWishlistView {
  return {
    title: wishlist.title,
    description: wishlist.description,
    occasion: wishlist.occasion,
    eventDate: wishlist.eventDate,
    gifts,
  };
}

@Injectable()
export class SharedWishlistsService {
  constructor(
    private readonly wishlists: WishlistsService,
    private readonly gifts: GiftsService,
  ) {}

  async findByToken(shareToken: string): Promise<SharedWishlistView> {
    const wishlist = await this.wishlists.findByShareToken(shareToken);
    const gifts = await this.gifts.findAllForWishlist(wishlist);

    return toSharedWishlistView(wishlist, gifts);
  }
}
