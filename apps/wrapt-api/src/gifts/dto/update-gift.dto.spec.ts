import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { UpdateGiftDto } from './update-gift.dto.js';

function toPaths(errors: ValidationError[], prefix = ''): string[] {
  return errors.flatMap((error) => {
    const path = `${prefix}${error.property}`;
    const own = error.constraints ? [path] : [];
    return [...own, ...toPaths(error.children ?? [], `${path}.`)];
  });
}

// Mirrors the global ValidationPipe: transform first, then validate
// with the same whitelist options.
async function check(body: Record<string, unknown>) {
  const dto = plainToInstance(UpdateGiftDto, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, invalid: toPaths(errors) };
}

// Field formats are covered by the CreateGiftDto spec. This spec covers
// what PartialType changes: every field may be left out, and null means
// "clear" only where the column is nullable.
describe('UpdateGiftDto', () => {
  it('accepts an empty body', async () => {
    const { invalid } = await check({});

    expect(invalid).toEqual([]);
  });

  it.each([
    ['title', 'Headphones v2'],
    ['url', 'https://shop.example.com/headphones'],
    ['description', 'White now'],
    ['price', { amount: '149', currency: 'EUR' }],
    ['priority', 1],
    ['quantity', 3],
  ])('accepts %s alone', async (field, value) => {
    const { invalid } = await check({ [field]: value });

    expect(invalid).toEqual([]);
  });

  describe('null', () => {
    it.each(['url', 'description', 'price'])(
      'accepts null for %s to clear it',
      async (field) => {
        const { dto, invalid } = await check({ [field]: null });

        expect(invalid).toEqual([]);
        expect(dto[field as keyof UpdateGiftDto]).toBeNull();
      },
    );

    // These columns are NOT NULL: letting null through would turn a
    // client mistake into a 500 from the database.
    it.each(['title', 'priority', 'quantity'])(
      'rejects null for %s',
      async (field) => {
        const { invalid } = await check({ [field]: null });

        expect(invalid).toEqual([field]);
      },
    );
  });

  describe('price', () => {
    // PartialType makes only the top-level fields optional: a price is
    // still replaced as a whole, so amount and currency stay a pair.
    it('rejects an amount without a currency', async () => {
      const { invalid } = await check({ price: { amount: '149' } });

      expect(invalid).toEqual(['price.currency']);
    });

    it('rejects a currency without an amount', async () => {
      const { invalid } = await check({ price: { currency: 'USD' } });

      expect(invalid).toEqual(['price.amount']);
    });
  });

  describe('inherited rules', () => {
    it('trims the title', async () => {
      const { dto, invalid } = await check({ title: '  Headphones  ' });

      expect(invalid).toEqual([]);
      expect(dto.title).toBe('Headphones');
    });

    it('rejects a whitespace-only title', async () => {
      const { invalid } = await check({ title: '   ' });

      expect(invalid).toEqual(['title']);
    });

    it('rejects an http url', async () => {
      const { invalid } = await check({ url: 'http://shop.example.com' });

      expect(invalid).toEqual(['url']);
    });

    it('rejects a quantity above the limit', async () => {
      const { invalid } = await check({ quantity: 100 });

      expect(invalid).toEqual(['quantity']);
    });
  });

  it('rejects a wishlist id in the body', async () => {
    const { invalid } = await check({
      wishlistId: '0195f3a0-0000-7000-8000-000000000000',
    });

    expect(invalid).toEqual(['wishlistId']);
  });
});
