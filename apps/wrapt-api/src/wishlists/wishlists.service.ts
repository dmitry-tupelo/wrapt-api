import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CreateWishlistDto } from './dto/create-wishlist.dto.js';
import { UpdateWishlistDto } from './dto/update-wishlist.dto.js';
import { generateShareToken } from './share-token.js';
import { Wishlist } from './wishlist.entity.js';
import { WishlistView } from './wishlist.view.js';

function toWishlistView(entity: Wishlist): WishlistView {
  return {
    id: entity.id,
    title: entity.title,
    description: entity.description,
    occasion: entity.occasion,
    eventDate: entity.eventDate,
    visibility: entity.visibility,
    shareToken: entity.shareToken,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}

@Injectable()
export class WishlistsService {
  constructor(
    @InjectRepository(Wishlist)
    private readonly wishlists: Repository<Wishlist>,
  ) {}

  async create(ownerId: string, dto: CreateWishlistDto): Promise<WishlistView> {
    const wishlist = await this.wishlists.save({
      title: dto.title,
      description: dto.description,
      eventDate: dto.eventDate,
      visibility: dto.visibility,
      occasion: dto.occasion,
      ownerId: ownerId,
    });
    return toWishlistView(wishlist);
  }

  async findAllByOwner(ownerId: string): Promise<WishlistView[]> {
    const wishlists = await this.wishlists.find({
      where: { ownerId },
      order: { createdAt: 'DESC' },
    });
    return wishlists.map(toWishlistView);
  }

  async findOne(ownerId: string, id: string): Promise<WishlistView> {
    const wishlist = await this.wishlists.findOneBy({ ownerId, id });
    if (!wishlist) throw new NotFoundException('Wishlist not found');
    return toWishlistView(wishlist);
  }

  async update(
    ownerId: string,
    id: string,
    dto: UpdateWishlistDto,
  ): Promise<WishlistView> {
    const wishlist = await this.wishlists.findOneBy({ ownerId, id });
    if (!wishlist) throw new NotFoundException('Wishlist not found');

    const isVisibilityChanged =
      dto.visibility !== undefined && dto.visibility !== wishlist.visibility;

    if (isVisibilityChanged) {
      wishlist.shareToken = null;
    }

    this.wishlists.merge(wishlist, {
      title: dto.title,
      description: dto.description,
      eventDate: dto.eventDate,
      visibility: dto.visibility,
      occasion: dto.occasion,
    });

    const savedWishlist = await this.wishlists.save(wishlist);
    return toWishlistView(savedWishlist);
  }

  // Named remove, not delete, so it does not read like repository.delete().
  async remove(ownerId: string, id: string): Promise<void> {
    const result = await this.wishlists.delete({ ownerId, id });
    // affected is optional in TypeORM's types: no number counts as no row.
    if (!result.affected) throw new NotFoundException('Wishlist not found');
  }

  async assertOwned(ownerId: string, id: string): Promise<void> {
    const found = await this.wishlists.exists({ where: { id, ownerId } });
    if (!found) throw new NotFoundException('Wishlist not found');
  }

  async rotateShareLink(ownerId: string, id: string): Promise<WishlistView> {
    const wishlist = await this.wishlists.findOneBy({ ownerId, id });
    if (!wishlist) throw new NotFoundException('Wishlist not found');

    wishlist.shareToken = generateShareToken();

    const savedWishlist = await this.wishlists.save(wishlist);

    return toWishlistView(savedWishlist);
  }

  async revokeShareLink(ownerId: string, id: string): Promise<void> {
    const result = await this.wishlists.update(
      { ownerId, id },
      { shareToken: null },
    );
    if (!result.affected) throw new NotFoundException('Wishlist not found');
  }

  async findByShareToken(shareToken: string): Promise<WishlistView> {
    const wishlist = await this.wishlists.findOneBy({
      shareToken,
      visibility: In(['public', 'link']),
    });
    if (!wishlist) throw new NotFoundException('Wishlist not found');
    return toWishlistView(wishlist);
  }
}
