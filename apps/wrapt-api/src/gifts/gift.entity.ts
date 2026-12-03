import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { Wishlist } from '../wishlists/wishlist.entity.js';

// 1 lower, 2 medium, 3 higher
export const PRIORITIES = [1, 2, 3] as const;

export type Priority = (typeof PRIORITIES)[number];

@Entity('gifts')
@Check('CHK_gifts_priority', `"priority" IN (1, 2, 3)`)
@Check('CHK_gifts_quantity', `"quantity" >= 1`)
@Check('CHK_gifts_price_currency', `("price" IS NULL) = ("currency" IS NULL)`)
@Check('CHK_gifts_price', `"price" >= 0`)
export class Gift {
  @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()' })
  id!: string;

  @Index()
  @Column({ type: 'uuid' })
  wishlistId!: string;

  @ManyToOne(() => Wishlist, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wishlist_id' })
  wishlist?: Wishlist;

  @Column({ type: 'text' })
  title!: string;

  @Column({ type: 'text', nullable: true })
  url!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  price!: string | null;

  @Column({ type: 'char', length: 3, nullable: true })
  currency!: string | null;

  @Column({ type: 'smallint', default: 2 })
  priority!: Priority;

  @Column({ type: 'integer', default: 1 })
  quantity!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt!: Date | null;

  @VersionColumn()
  version!: number;
}
