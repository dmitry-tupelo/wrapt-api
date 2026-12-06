import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { CreateGiftDto } from './create-gift.dto.js';

// Errors of a nested object hang under its property as children.
// Flattening them into paths ('price.amount') lets a test say exactly
// which inner field failed.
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
  const dto = plainToInstance(CreateGiftDto, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, invalid: toPaths(errors) };
}

const price = { amount: '199.90', currency: 'EUR' };

describe('CreateGiftDto', () => {
  it('accepts a title alone', async () => {
    const { invalid } = await check({ title: 'Headphones' });

    expect(invalid).toEqual([]);
  });

  it('accepts every field', async () => {
    const { invalid } = await check({
      title: 'Headphones',
      url: 'https://shop.example.com/headphones?color=black',
      description: 'Black, over-ear',
      price,
      priority: 3,
      quantity: 2,
    });

    expect(invalid).toEqual([]);
  });

  describe('title', () => {
    it('trims surrounding whitespace', async () => {
      const { dto, invalid } = await check({ title: '  Headphones  ' });

      expect(invalid).toEqual([]);
      expect(dto.title).toBe('Headphones');
    });

    it.each([
      ['missing', undefined],
      ['null', null],
      ['empty', ''],
      ['whitespace only', '   '],
      ['a number', 123],
      ['too long', 'a'.repeat(201)],
    ])('rejects a title that is %s', async (_, title) => {
      const { invalid } = await check({ title });

      expect(invalid).toEqual(['title']);
    });
  });

  describe('url', () => {
    it.each([
      ['null', null],
      ['the longest allowed', `https://shop.example.com/${'a'.repeat(2023)}`],
    ])('accepts %s', async (_, url) => {
      const { invalid } = await check({ title: 'x', url });

      expect(invalid).toEqual([]);
    });

    it.each([
      // http is rejected on purpose: links are https only.
      ['http', 'http://shop.example.com/headphones'],
      ['ftp', 'ftp://shop.example.com/headphones'],
      ['javascript', 'javascript:alert(1)'],
      ['no protocol', 'shop.example.com/headphones'],
      ['not a url', 'headphones'],
      ['too long', `https://shop.example.com/${'a'.repeat(2024)}`],
      ['a number', 123],
    ])('rejects %s', async (_, url) => {
      const { invalid } = await check({ title: 'x', url });

      expect(invalid).toEqual(['url']);
    });
  });

  describe('description', () => {
    it('accepts null', async () => {
      const { invalid } = await check({ title: 'x', description: null });

      expect(invalid).toEqual([]);
    });

    it.each([
      ['too long', 'a'.repeat(1001)],
      ['a number', 123],
    ])('rejects a description that is %s', async (_, description) => {
      const { invalid } = await check({ title: 'x', description });

      expect(invalid).toEqual(['description']);
    });
  });

  describe('price', () => {
    it('accepts null', async () => {
      const { invalid } = await check({ title: 'x', price: null });

      expect(invalid).toEqual([]);
    });

    it('turns the object into a PriceDto', async () => {
      const { dto } = await check({ title: 'x', price });

      expect(dto.price).toEqual(price);
      expect(dto.price?.constructor.name).toBe('PriceDto');
    });

    it.each([
      ['a string', '199.90'],
      ['a number', 199.9],
      ['an array', []],
      ['an array of prices', [price]],
    ])('rejects a price that is %s', async (_, value) => {
      const { invalid } = await check({ title: 'x', price: value });

      expect(invalid).toEqual(['price']);
    });

    it('rejects a price without a currency', async () => {
      const { invalid } = await check({
        title: 'x',
        price: { amount: '199.90' },
      });

      expect(invalid).toEqual(['price.currency']);
    });

    it('rejects a price without an amount', async () => {
      const { invalid } = await check({
        title: 'x',
        price: { currency: 'EUR' },
      });

      expect(invalid).toEqual(['price.amount']);
    });

    it('rejects an unknown field inside the price', async () => {
      const { invalid } = await check({
        title: 'x',
        price: { ...price, discount: '10' },
      });

      expect(invalid).toEqual(['price.discount']);
    });

    describe('amount', () => {
      // The amount comes out the way Postgres returns numeric(12,2), so
      // the response to a write matches every later read.
      it.each([
        ['zero', '0', '0.00'],
        ['zero with decimals', '0.5', '0.50'],
        ['whole', '199', '199.00'],
        ['one decimal digit', '199.9', '199.90'],
        ['two decimal digits', '199.90', '199.90'],
        ['the largest numeric(12,2)', '9999999999.99', '9999999999.99'],
      ])('accepts %s and writes it as %s', async (_, amount, expected) => {
        const { dto, invalid } = await check({
          title: 'x',
          price: { amount, currency: 'EUR' },
        });

        expect(invalid).toEqual([]);
        expect(dto.price?.amount).toBe(expected);
      });

      it.each([
        ['leading zeros', '007.5'],
        ['double zero', '00'],
        ['a leading zero', '01'],
        ['negative', '-1'],
        ['three decimal digits', '1.999'],
        ['eleven whole digits', '12345678901'],
        ['no whole part', '.5'],
        ['a trailing dot', '1.'],
        ['a comma', '1,5'],
        ['surrounding spaces', ' 1 '],
        ['an exponent', '1e5'],
        ['not a number', 'abc'],
        ['empty', ''],
        ['a number instead of a string', 199.9],
        ['null', null],
      ])('rejects %s', async (_, amount) => {
        const { invalid } = await check({
          title: 'x',
          price: { amount, currency: 'EUR' },
        });

        expect(invalid).toEqual(['price.amount']);
      });

      it('explains the format in words, not with the regex', async () => {
        const dto = plainToInstance(CreateGiftDto, {
          title: 'x',
          price: { amount: '1.999', currency: 'EUR' },
        });
        const [error] = await validate(dto);
        const [message] = Object.values(error.children?.[0].constraints ?? {});

        expect(message).toBe(
          'amount must be a decimal string with up to 10 whole digits and 2 decimal places, e.g. "199.90"',
        );
      });
    });

    describe('currency', () => {
      it.each(['EUR', 'USD', 'RUB'])('accepts %s', async (currency) => {
        const { invalid } = await check({
          title: 'x',
          price: { amount: '1', currency },
        });

        expect(invalid).toEqual([]);
      });

      // Stored codes must be upper case, or 'eur' and 'EUR' would be
      // two different currencies in comparisons and grouping.
      it.each(['eur', 'Eur'])('upper-cases %s', async (currency) => {
        const { dto, invalid } = await check({
          title: 'x',
          price: { amount: '1', currency },
        });

        expect(invalid).toEqual([]);
        expect(dto.price?.currency).toBe('EUR');
      });

      it.each([
        ['an unknown code', 'XYZ'],
        ['an unknown code in lower case', 'xyz'],
        ['a symbol', '€'],
        ['a number', 978],
        ['too long', 'EURO'],
        ['null', null],
      ])('rejects %s', async (_, currency) => {
        const { invalid } = await check({
          title: 'x',
          price: { amount: '1', currency },
        });

        expect(invalid).toEqual(['price.currency']);
      });
    });
  });

  describe('priority', () => {
    it.each([1, 2, 3])('accepts %s', async (priority) => {
      const { invalid } = await check({ title: 'x', priority });

      expect(invalid).toEqual([]);
    });

    it.each([
      ['zero', 0],
      ['above the scale', 4],
      ['a string', '2'],
      ['null', null],
    ])('rejects %s', async (_, priority) => {
      const { invalid } = await check({ title: 'x', priority });

      expect(invalid).toEqual(['priority']);
    });
  });

  describe('quantity', () => {
    it.each([1, 99])('accepts %s', async (quantity) => {
      const { invalid } = await check({ title: 'x', quantity });

      expect(invalid).toEqual([]);
    });

    // Anything the integer column cannot hold must be a 400, not a
    // database error.
    it.each([
      ['zero', 0],
      ['negative', -1],
      ['above the limit', 100],
      ['beyond the integer column', 3_000_000_000],
      ['a fraction', 1.5],
      ['a string', '2'],
      ['null', null],
    ])('rejects %s', async (_, quantity) => {
      const { invalid } = await check({ title: 'x', quantity });

      expect(invalid).toEqual(['quantity']);
    });
  });

  it.each([
    ['wishlistId', '0195f3a0-0000-7000-8000-000000000000'],
    ['version', 5],
  ])('rejects %s in the body', async (field, value) => {
    const { invalid } = await check({ title: 'x', [field]: value });

    expect(invalid).toEqual([field]);
  });
});
