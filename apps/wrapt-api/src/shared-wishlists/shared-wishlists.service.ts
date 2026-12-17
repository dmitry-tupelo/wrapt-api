import { Injectable } from '@nestjs/common';
import { GiftView } from '../gifts/gift.view.js';
import { GiftsService } from '../gifts/gifts.service.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { WishlistView } from '../wishlists/wishlist.view.js';
import { WishlistsService } from '../wishlists/wishlists.service.js';
import { SharedGiftView } from './shared-gift.view.js';
import { SharedWishlistView } from './shared-wishlist.view.js';

function toSharedGiftView(
  gift: GiftView,
  reservedCount: number | null,
): SharedGiftView {
  return {
    id: gift.id,
    title: gift.title,
    description: gift.description,
    url: gift.url,
    priority: gift.priority,
    price: gift.price,
    quantity: gift.quantity,
    createdAt: gift.createdAt,
    updatedAt: gift.updatedAt,
    availableQuantity:
      reservedCount !== null
        ? Math.max(0, gift.quantity - reservedCount)
        : null,
  };
}

function toSharedWishlistView(
  wishlist: WishlistView,
  gifts: SharedGiftView[],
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
    private readonly reservations: ReservationsService,
  ) {}

  async findByToken(shareToken: string): Promise<SharedWishlistView> {
    const wishlist = await this.wishlists.findByShareToken(shareToken);
    const gifts = await this.gifts.findAllForWishlist(wishlist);
    let counts: Map<string, number> | null = null;
    if (wishlist.visibility === 'link') {
      counts = await this.reservations.countByGiftIds(
        gifts.map((item) => item.id),
      );
    }

    const sharedGifts = gifts.map((gift) =>
      toSharedGiftView(
        gift,
        counts === null ? null : (counts.get(gift.id) ?? 0),
      ),
    );

    return toSharedWishlistView(wishlist, sharedGifts);
  }
}
