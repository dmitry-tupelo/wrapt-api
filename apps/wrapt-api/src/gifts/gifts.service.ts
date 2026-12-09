import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WishlistView } from '../wishlists/wishlist.view.js';
import { WishlistsService } from '../wishlists/wishlists.service.js';
import { CreateGiftDto } from './dto/create-gift.dto.js';
import { UpdateGiftDto } from './dto/update-gift.dto.js';
import { Gift } from './gift.entity.js';
import { GiftView, PriceView } from './gift.view.js';

function toGiftView(gift: Gift): GiftView {
  return {
    id: gift.id,
    title: gift.title,
    url: gift.url,
    description: gift.description,
    priority: gift.priority,
    quantity: gift.quantity,
    price:
      gift.priceAmount !== null && gift.priceCurrency !== null
        ? { amount: gift.priceAmount, currency: gift.priceCurrency }
        : null,
    createdAt: gift.createdAt,
    updatedAt: gift.updatedAt,
  };
}

// The explicit return type makes a wrong key a compile error: keys that
// come in through a spread are not checked against the entity.
type PriceColumns = {
  priceAmount: string | null | undefined;
  priceCurrency: string | null | undefined;
};

// undefined: price not sent, merge() keeps both columns.
// null: price cleared, both columns become NULL.
function toPriceColumns(price: PriceView | null | undefined): PriceColumns {
  if (price === undefined) {
    return { priceAmount: undefined, priceCurrency: undefined };
  }
  if (price === null) {
    return { priceAmount: null, priceCurrency: null };
  }
  return { priceAmount: price.amount, priceCurrency: price.currency };
}

@Injectable()
export class GiftsService {
  constructor(
    @InjectRepository(Gift)
    private readonly gifts: Repository<Gift>,
    private readonly wishlists: WishlistsService,
  ) {}

  private async findOwnOrThrow(
    ownerId: string,
    wishlistId: string,
    id: string,
  ): Promise<Gift> {
    await this.wishlists.assertOwned(ownerId, wishlistId);

    const gift = await this.gifts.findOneBy({ wishlistId, id });
    if (!gift) throw new NotFoundException('Gift not found');
    return gift;
  }

  async create(
    ownerId: string,
    wishlistId: string,
    dto: CreateGiftDto,
  ): Promise<GiftView> {
    await this.wishlists.assertOwned(ownerId, wishlistId);

    const savedGift = await this.gifts.save({
      wishlistId,
      title: dto.title,
      url: dto.url,
      description: dto.description,
      priority: dto.priority,
      quantity: dto.quantity,
      ...toPriceColumns(dto.price),
    });
    return toGiftView(savedGift);
  }

  async findAllInWishlist(
    ownerId: string,
    wishlistId: string,
  ): Promise<GiftView[]> {
    await this.wishlists.assertOwned(ownerId, wishlistId);

    return (
      await this.gifts.find({
        where: { wishlistId },
        order: { priority: 'DESC', createdAt: 'DESC' },
      })
    ).map(toGiftView);
  }

  async findOne(
    ownerId: string,
    wishlistId: string,
    id: string,
  ): Promise<GiftView> {
    const gift = await this.findOwnOrThrow(ownerId, wishlistId, id);
    return toGiftView(gift);
  }

  async update(
    ownerId: string,
    wishlistId: string,
    id: string,
    dto: UpdateGiftDto,
  ): Promise<GiftView> {
    const gift = await this.findOwnOrThrow(ownerId, wishlistId, id);

    this.gifts.merge(gift, {
      title: dto.title,
      url: dto.url,
      description: dto.description,
      priority: dto.priority,
      quantity: dto.quantity,
      ...toPriceColumns(dto.price),
    });
    const savedGift = await this.gifts.save(gift);

    return toGiftView(savedGift);
  }

  async remove(ownerId: string, wishlistId: string, id: string): Promise<void> {
    await this.findOwnOrThrow(ownerId, wishlistId, id);

    const result = await this.gifts.softDelete({ wishlistId, id });
    if (!result.affected) throw new NotFoundException('Gift not found');
  }

  // Does not check access: the caller must pass a wishlist it already resolved through an access check.
  async findAllForWishlist(wishlist: WishlistView): Promise<GiftView[]> {
    const gifts = await this.gifts.find({
      where: { wishlistId: wishlist.id },
      order: { priority: 'DESC', createdAt: 'DESC' },
    });

    return gifts.map((gift) => toGiftView(gift));
  }
}
