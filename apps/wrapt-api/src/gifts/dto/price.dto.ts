import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsISO4217CurrencyCode, Matches } from 'class-validator';

// Fits numeric(12,2): up to 10 whole digits without leading zeros,
// then up to 2 decimal digits.
const AMOUNT = /^(0|[1-9]\d{0,9})(\.\d{1,2})?$/;

// Writes the amount the way Postgres returns numeric(12,2), so a
// response right after a write matches every later read:
// '199.9' -> '199.90', '150' -> '150.00'. Works on the string,
// not on a float. Anything that does not match is left for @Matches.
function toTwoDecimals(value: unknown): unknown {
  if (typeof value !== 'string' || !AMOUNT.test(value)) return value;
  const [whole, fraction = ''] = value.split('.');
  return `${whole}.${fraction.padEnd(2, '0')}`;
}

export class PriceDto {
  // The plugin does not read a regex from a constant: pattern is explicit.
  @ApiProperty({
    pattern: AMOUNT.source,
    example: '199.90',
    description:
      'Decimal as a string: up to 10 whole digits and 2 decimal places.',
  })
  // Without a message, class-validator shows the client the regex.
  @Matches(AMOUNT, {
    message:
      '$property must be a decimal string with up to 10 whole digits and 2 decimal places, e.g. "199.90"',
  })
  @Transform(({ value }) => toTwoDecimals(value))
  amount!: string;

  @IsISO4217CurrencyCode()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  currency!: string;
}
