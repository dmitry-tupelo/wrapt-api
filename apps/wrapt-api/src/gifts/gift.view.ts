import { ApiProperty } from '@nestjs/swagger';
import { PRIORITIES, type Priority } from './gift.entity.js';

export class PriceView {
  /** Decimal as a string with two decimal places, so no precision is lost. */
  @ApiProperty({ example: '199.90' })
  amount!: string;

  /** ISO 4217 currency code. */
  @ApiProperty({ example: 'EUR' })
  currency!: string;
}

export class GiftView {
  id!: string;
  title!: string;
  url!: string | null;
  description!: string | null;

  /** 1 is low, 3 is high. */
  // Explicit enum: see CreateGiftDto.
  @ApiProperty({ enum: PRIORITIES, enumName: 'Priority' })
  priority!: Priority;

  quantity!: number;

  /** Null when the gift has no price. */
  price!: PriceView | null;

  createdAt!: Date;
  updatedAt!: Date;
}
