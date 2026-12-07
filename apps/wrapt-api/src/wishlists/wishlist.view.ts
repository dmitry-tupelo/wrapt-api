import { ApiProperty } from '@nestjs/swagger';
import {
  OCCASIONS,
  VISIBILITY,
  type Occasion,
  type Visibility,
} from './wishlist.entity.js';

export class WishlistView {
  id!: string;
  title!: string;
  description!: string | null;
  // Explicit enum: see CreateWishlistDto.
  @ApiProperty({ enum: OCCASIONS, enumName: 'Occasion' })
  occasion!: Occasion;

  /** Date of the occasion, without time. */
  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    example: '2027-03-14',
  })
  eventDate!: string | null;

  shareToken!: string | null;

  @ApiProperty({ enum: VISIBILITY, enumName: 'Visibility' })
  visibility!: Visibility;
  createdAt!: Date;
  updatedAt!: Date;
}
