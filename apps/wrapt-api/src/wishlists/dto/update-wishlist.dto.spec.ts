import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateWishlistDto } from './update-wishlist.dto.js';

// Mirrors the global ValidationPipe: transform first, then validate
// with the same whitelist options.
async function check(body: Record<string, unknown>) {
  const dto = plainToInstance(UpdateWishlistDto, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, invalid: errors.map((e) => e.property) };
}

// Field formats (lengths, date shape, allowed values) are covered by the
// CreateWishlistDto spec. This spec covers what PartialType changes:
// every field may be left out, and null means "clear" only where the
// column is nullable.
describe('UpdateWishlistDto', () => {
  it('accepts an empty body', async () => {
    const { invalid } = await check({});

    expect(invalid).toEqual([]);
  });

  it.each([
    ['title', 'Birthday 31'],
    ['description', 'Size L now'],
    ['eventDate', '2027-03-14'],
    ['occasion', 'wedding'],
    ['visibility', 'public'],
  ])('accepts %s alone', async (field, value) => {
    const { invalid } = await check({ [field]: value });

    expect(invalid).toEqual([]);
  });

  describe('null', () => {
    it.each(['description', 'eventDate'])(
      'accepts null for %s to clear it',
      async (field) => {
        const { dto, invalid } = await check({ [field]: null });

        expect(invalid).toEqual([]);
        expect(dto[field as keyof UpdateWishlistDto]).toBeNull();
      },
    );

    // These columns are NOT NULL: letting null through would turn a
    // client mistake into a 500 from the database.
    it.each(['title', 'occasion', 'visibility'])(
      'rejects null for %s',
      async (field) => {
        const { invalid } = await check({ [field]: null });

        expect(invalid).toEqual([field]);
      },
    );
  });

  describe('inherited rules', () => {
    it('trims the title', async () => {
      const { dto, invalid } = await check({ title: '  Birthday 31  ' });

      expect(invalid).toEqual([]);
      expect(dto.title).toBe('Birthday 31');
    });

    it('rejects a whitespace-only title', async () => {
      const { invalid } = await check({ title: '   ' });

      expect(invalid).toEqual(['title']);
    });

    it('rejects an invalid value that is present', async () => {
      const { invalid } = await check({ occasion: 'banana' });

      expect(invalid).toEqual(['occasion']);
    });
  });

  it('rejects an owner id in the body', async () => {
    const { invalid } = await check({
      ownerId: '0195f3a0-0000-7000-8000-000000000000',
    });

    expect(invalid).toEqual(['ownerId']);
  });
});
