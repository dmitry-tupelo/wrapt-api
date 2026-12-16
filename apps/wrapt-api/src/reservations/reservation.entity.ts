import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { Gift } from '../gifts/gift.entity.js';
import { User } from '../users/user.entity.js';

@Entity('reservations')
@Unique('UQ_reservations_gift_id_user_id', ['giftId', 'userId'])
export class Reservation {
  @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()' })
  id!: string;

  @Column({ type: 'uuid' })
  giftId!: string;

  @ManyToOne(() => Gift, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gift_id' })
  gift?: Gift;

  @Index()
  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
