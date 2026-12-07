import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity.js';

export const OCCASIONS = ['birthday', 'wedding', 'newYear', 'other'] as const;

export type Occasion = (typeof OCCASIONS)[number];

export const VISIBILITY = ['private', 'link', 'public'] as const;

export type Visibility = (typeof VISIBILITY)[number];

@Entity('wishlists')
@Check(
  'CHK_wishlists_occasion',
  `"occasion" IN ('birthday', 'wedding', 'newYear', 'other')`,
)
@Check(
  'CHK_wishlists_visibility',
  `"visibility" IN ('private', 'link', 'public')`,
)
export class Wishlist {
  @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()' })
  id!: string;

  @Index()
  @Column({ type: 'uuid' })
  ownerId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner?: User;

  @Column({ type: 'text' })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'text', default: 'other' })
  occasion!: Occasion;

  @Column({ type: 'date', nullable: true })
  eventDate!: string | null;

  @Column({ type: 'text', nullable: true, unique: true })
  shareToken!: string | null;

  @Column({ type: 'text', default: 'private' })
  visibility!: Visibility;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
