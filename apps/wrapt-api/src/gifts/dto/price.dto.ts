import { Transform } from 'class-transformer';
import { IsISO4217CurrencyCode, Matches } from 'class-validator';

export class PriceDto {
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  amount!: string;

  @IsISO4217CurrencyCode()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  currency!: string;
}
