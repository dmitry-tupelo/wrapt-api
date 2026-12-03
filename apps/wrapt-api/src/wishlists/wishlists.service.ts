import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateWishlistDto } from './dto/create-wishlist.dto.js';
import { Occasion, Visibility, Wishlist } from './wishlist.entity.js';

export type WishlistView = {
  id: string;
  title: string;
  description: string | null;
  occasion: Occasion;
  eventDate: string | null;
  visibility: Visibility;
  createdAt: Date;
  updatedAt: Date;
};

function toWishlistView(entity: Wishlist): WishlistView {
  return {
    id: entity.id,
    title: entity.title,
    description: entity.description,
    occasion: entity.occasion,
    eventDate: entity.eventDate,
    visibility: entity.visibility,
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
}
