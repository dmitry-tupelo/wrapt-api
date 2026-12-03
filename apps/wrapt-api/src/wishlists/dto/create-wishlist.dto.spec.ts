import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateWishlistDto } from './create-wishlist.dto.js';

// Mirrors the global ValidationPipe: transform first, then validate
// with the same whitelist options.
async function check(body: Record<string, unknown>) {
  const dto = plainToInstance(CreateWishlistDto, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, invalid: errors.map((e) => e.property) };
}

describe('CreateWishlistDto', () => {
  it('accepts a title alone', async () => {
    const { invalid } = await check({ title: 'Birthday 30' });

    expect(invalid).toEqual([]);
  });

  it('accepts every field', async () => {
    const { invalid } = await check({
      title: 'Birthday 30',
      description: 'Size M, anything green',
      eventDate: '2026-03-14',
      occasion: 'birthday',
      visibility: 'link',
    });

    expect(invalid).toEqual([]);
  });

  describe('title', () => {
    it('trims surrounding whitespace', async () => {
      const { dto, invalid } = await check({ title: '  Birthday 30  ' });

      expect(invalid).toEqual([]);
      expect(dto.title).toBe('Birthday 30');
    });

    it.each([
      ['missing', undefined],
      ['empty', ''],
      ['whitespace only', '   '],
      ['a number', 123],
      ['too long', 'a'.repeat(201)],
    ])('rejects a title that is %s', async (_, title) => {
      const { invalid } = await check({ title });

      expect(invalid).toEqual(['title']);
    });
  });

  describe('description', () => {
    it('accepts null', async () => {
      const { invalid } = await check({ title: 'x', description: null });

      expect(invalid).toEqual([]);
    });

    it('rejects a description that is too long', async () => {
      const { invalid } = await check({
        title: 'x',
        description: 'a'.repeat(501),
      });

      expect(invalid).toEqual(['description']);
    });
  });

  describe('eventDate', () => {
    it('accepts null', async () => {
      const { invalid } = await check({ title: 'x', eventDate: null });

      expect(invalid).toEqual([]);
    });

    it.each([
      ['a date with time', '2026-03-14T10:00:00Z'],
      ['the basic ISO format', '20260314'],
      ['a day that does not exist', '2026-02-30'],
      ['an unpadded month', '2026-3-14'],
      ['not a date', 'banana'],
      ['a number', 20260314],
    ])('rejects %s', async (_, eventDate) => {
      const { invalid } = await check({ title: 'x', eventDate });

      expect(invalid).toEqual(['eventDate']);
    });
  });

  describe.each(['occasion', 'visibility'] as const)('%s', (field) => {
    it.each([
      ['an unknown value', 'banana'],
      ['null', null],
    ])('rejects %s', async (_, value) => {
      const { invalid } = await check({ title: 'x', [field]: value });

      expect(invalid).toEqual([field]);
    });
  });

  it('rejects an owner id in the body', async () => {
    const { invalid } = await check({
      title: 'x',
      ownerId: '0195f3a0-0000-7000-8000-000000000000',
    });

    expect(invalid).toEqual(['ownerId']);
  });
});
