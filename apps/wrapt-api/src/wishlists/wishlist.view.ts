import { ApiProperty } from '@nestjs/swagger';
import type { Occasion, Visibility } from './wishlist.entity.js';

export class WishlistView {
  id!: string;
  title!: string;
  description!: string | null;
  occasion!: Occasion;

  /** Date of the occasion, without time. */
  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    example: '2027-03-14',
  })
  eventDate!: string | null;

  visibility!: Visibility;
  createdAt!: Date;
  updatedAt!: Date;
}
