import { PartialType } from '@nestjs/swagger';
import { CreateGiftDto } from './create-gift.dto.js';

export class UpdateGiftDto extends PartialType(CreateGiftDto, {
  skipNullProperties: false,
}) {}
