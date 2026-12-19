import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  In,
  IsNull,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { Gift } from '../gifts/gift.entity.js';
import { Wishlist } from '../wishlists/wishlist.entity.js';
import { Reservation } from './reservation.entity.js';
import {
  MyReservationView,
  ReservationListItemView,
  ReservationView,
} from './reservation.view.js';

function toReservationView(entity: Reservation): ReservationView {
  return {
    id: entity.id,
    giftId: entity.giftId,
    createdAt: entity.createdAt,
  };
}

function toReservationListItemView(
  reservation: Reservation,
): ReservationListItemView {
  const gift = reservation.gift;
  const wishlist = gift?.wishlist;

  if (!gift || !wishlist) {
    throw new Error(
      `Reservation ${reservation.id} loaded without its gift or wishlist`,
    );
  }

  return {
    id: reservation.id,
    createdAt: reservation.createdAt,
    gift: {
      id: gift.id,
      title: gift.title,
      url: gift.url,
      price:
        gift.priceAmount !== null && gift.priceCurrency !== null
          ? { amount: gift.priceAmount, currency: gift.priceCurrency }
          : null,
      quantity: gift.quantity,
    },
    wishlist: {
      id: wishlist.id,
      title: wishlist.title,
      occasion: wishlist.occasion,
      eventDate: wishlist.eventDate,
    },
  };
}

@Injectable()
export class ReservationsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Reservation)
    private readonly reservations: Repository<Reservation>,
  ) {}

  async reserveGift(
    userId: string,
    shareToken: string,
    giftId: string,
  ): Promise<ReservationView> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const wishlist = await manager.findOneBy(Wishlist, {
          shareToken,
          visibility: 'link',
        });
        if (!wishlist) throw new NotFoundException('Wishlist not found');

        if (wishlist.ownerId === userId)
          throw new ForbiddenException('You cannot reserve your own gift', {
            errorCode: 'own_gift',
          });

        const gift = await manager.findOne(Gift, {
          where: { id: giftId, wishlistId: wishlist.id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!gift) throw new NotFoundException('Gift not found');

        const reservationCount = await manager.count(Reservation, {
          where: { giftId },
        });
        if (reservationCount >= gift.quantity)
          throw new ConflictException('Gift already booked', {
            errorCode: 'gift_fully_reserved',
          });

        const reservation = await manager.save(
          manager.create(Reservation, { giftId, userId }),
        );
        return toReservationView(reservation);
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string; constraint?: string }).code ===
          '23505' &&
        (error.driverError as { constraint?: string }).constraint ===
          'UQ_reservations_gift_id_user_id'
      ) {
        throw new ConflictException('You already have a reservation', {
          errorCode: 'already_reserved',
        });
      }
      throw error;
    }
  }

  async cancel(userId: string, id: string): Promise<void> {
    const result = await this.reservations.delete({ userId, id });
    if (!result.affected) throw new NotFoundException('Reservation not found');
  }

  async countByGiftIds(giftIds: string[]): Promise<Map<string, number>> {
    if (giftIds.length === 0) return new Map();

    const rows = await this.reservations
      .createQueryBuilder('reservation')
      .select('reservation.giftId', 'giftId')
      .addSelect('COUNT(*)::int', 'count')
      .where('reservation.giftId IN (:...ids)', { ids: giftIds })
      .groupBy('reservation.giftId')
      .getRawMany<{ giftId: string; count: number }>();

    return new Map(rows.map((r) => [r.giftId, r.count]));
  }

  async findOwnByGiftIds(
    userId: string,
    giftIds: string[],
  ): Promise<Map<string, MyReservationView>> {
    if (giftIds.length === 0) return new Map();

    const reservations = await this.reservations.find({
      where: {
        userId,
        giftId: In(giftIds),
      },
    });
    return new Map(
      reservations.map((item) => [
        item.giftId,
        { id: item.id, createdAt: item.createdAt },
      ]),
    );
  }

  async findMine(userId: string): Promise<ReservationListItemView[]> {
    const rows = await this.reservations.find({
      where: { userId, gift: { id: Not(IsNull()) } },
      relations: { gift: { wishlist: true } },
      order: { createdAt: 'DESC' },
    });

    return rows.map((item) => toReservationListItemView(item));
  }
}
