import { Transform } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  type Occasion,
  OCCASIONS,
  VISIBILITY,
  type Visibility,
} from '../wishlist.entity.js';

export class CreateWishlistDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title!: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsString()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  eventDate?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(VISIBILITY)
  visibility?: Visibility;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(OCCASIONS)
  occasion?: Occasion;
}
