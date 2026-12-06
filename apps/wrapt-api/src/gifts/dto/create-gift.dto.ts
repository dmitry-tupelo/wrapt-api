import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PRIORITIES, type Priority } from '../gift.entity.js';
import { PriceDto } from './price.dto.js';

export class CreateGiftDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title!: string;

  @IsOptional()
  @IsUrl({
    require_protocol: true,
    protocols: ['https'],
    max_allowed_length: 2048,
  })
  url?: string | null;

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PriceDto)
  price?: PriceDto | null;

  // enum is set explicitly: the plugin takes it from the union type, and
  // TypeScript does not keep the order of union members stable between builds.
  @ApiProperty({ enum: PRIORITIES, enumName: 'Priority' })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(PRIORITIES)
  priority?: Priority;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(99)
  quantity?: number;
}
