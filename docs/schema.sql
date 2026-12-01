-- Target database schema (design reference, not a migration).
-- Migrations are written separately with TypeORM; this file is the source of truth for the design.

CREATE EXTENSION IF NOT EXISTS citext;

-- ---------------------------------------------------------------------------
-- users: credentials only; public data lives in user_profiles
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    -- citext: Foo@x.com and foo@x.com are the same address
    email             citext      NOT NULL UNIQUE,
    password_hash     text        NOT NULL,
    email_verified_at timestamptz NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT users_email_length CHECK (char_length(email) <= 254)
);

-- ---------------------------------------------------------------------------
-- user_profiles: 1:1 with users, primary key is also the foreign key
-- ---------------------------------------------------------------------------
CREATE TABLE user_profiles (
    user_id      uuid         PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    -- citext has no length modifier, so the length is enforced by a CHECK
    username     citext       NOT NULL UNIQUE,
    display_name varchar(100) NOT NULL,
    avatar_url   text         NULL,
    bio          varchar(500) NULL,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT user_profiles_username_format CHECK (username ~ '^[a-z0-9_]{3,30}$')
);

-- ---------------------------------------------------------------------------
-- wishlists
-- ---------------------------------------------------------------------------
CREATE TABLE wishlists (
    id              uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id        uuid         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title           varchar(100) NOT NULL,
    description     text         NULL,
    event_date      date         NULL,
    -- private: owner only; link: anyone with share_token; public: listed on the profile
    visibility      varchar(16)  NOT NULL DEFAULT 'private',
    share_token     uuid         NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    cover_image_url text         NULL,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT wishlists_visibility_valid CHECK (visibility IN ('private', 'link', 'public'))
);

-- Postgres does not index foreign keys automatically
CREATE INDEX wishlists_owner_id_idx ON wishlists (owner_id);

-- ---------------------------------------------------------------------------
-- wishlist_items
-- ---------------------------------------------------------------------------
CREATE TABLE wishlist_items (
    id             uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    wishlist_id    uuid         NOT NULL REFERENCES wishlists (id) ON DELETE CASCADE,
    title          varchar(200) NOT NULL,
    description    text         NULL,
    url            text         NULL,
    image_url      text         NULL,
    -- amount in the currency's minor units (e.g. kopecks/cents); 1999.99 RUB = 199999
    price_minor    bigint       NULL,
    currency       char(3)      NULL,
    priority       smallint     NULL,
    -- ordering inside a wishlist; intentionally NOT unique to keep reordering simple
    position       integer      NOT NULL,

    -- reservation: at most one per item (no quantity)
    -- SET NULL: if the gifter deletes their account, the item becomes free again
    reserved_by_id uuid         NULL REFERENCES users (id) ON DELETE SET NULL,
    reserved_at    timestamptz  NULL,
    -- the owner marked the gift as received; status is derived, not stored
    received_at    timestamptz  NULL,

    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT wishlist_items_price_with_currency
        CHECK ((price_minor IS NULL) = (currency IS NULL)),
    CONSTRAINT wishlist_items_price_non_negative
        CHECK (price_minor >= 0),
    CONSTRAINT wishlist_items_currency_format
        CHECK (currency ~ '^[A-Z]{3}$'),
    CONSTRAINT wishlist_items_priority_range
        CHECK (priority BETWEEN 1 AND 3),
    -- "who" and "when" are either both set or both empty
    CONSTRAINT wishlist_items_reservation_pair
        CHECK ((reserved_by_id IS NULL) = (reserved_at IS NULL))
);

-- list items of a wishlist in order
CREATE INDEX wishlist_items_wishlist_id_position_idx ON wishlist_items (wishlist_id, position);
-- "my reservations" page; partial index skips the many unreserved items
CREATE INDEX wishlist_items_reserved_by_id_idx ON wishlist_items (reserved_by_id)
    WHERE reserved_by_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Rules enforced in the service layer (cannot be a single-row CHECK):
--   * a user cannot reserve an item from their own wishlist
--     (needs wishlists.owner_id, i.e. another table)
--   * a received item cannot be reserved: the reserve UPDATE has
--     WHERE reserved_by_id IS NULL AND received_at IS NULL; 0 rows -> 409 Conflict
--   * updated_at is maintained by TypeORM (@UpdateDateColumn), not by the database
-- ---------------------------------------------------------------------------
