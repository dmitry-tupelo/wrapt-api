import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateGifts1796467357502 implements MigrationInterface {
  name = 'CreateGifts1796467357502';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "gifts" ("id" uuid NOT NULL DEFAULT uuidv7(), "wishlist_id" uuid NOT NULL, "title" text NOT NULL, "url" text, "description" text, "price_amount" numeric(12,2), "price_currency" character(3), "priority" smallint NOT NULL DEFAULT '2', "quantity" integer NOT NULL DEFAULT '1', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "version" integer NOT NULL, CONSTRAINT "CHK_gifts_price_amount" CHECK ("price_amount" >= 0), CONSTRAINT "CHK_gifts_price_pair" CHECK (("price_amount" IS NULL) = ("price_currency" IS NULL)), CONSTRAINT "CHK_gifts_quantity" CHECK ("quantity" >= 1), CONSTRAINT "CHK_gifts_priority" CHECK ("priority" IN (1, 2, 3)), CONSTRAINT "PK_54242922934e1f322861d116af7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_87f5409a35050a18903b6fbbfe" ON "gifts"  ("wishlist_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "gifts" ADD CONSTRAINT "FK_87f5409a35050a18903b6fbbfe4" FOREIGN KEY ("wishlist_id") REFERENCES "wishlists"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "gifts" DROP CONSTRAINT "FK_87f5409a35050a18903b6fbbfe4"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_87f5409a35050a18903b6fbbfe"`,
    );
    await queryRunner.query(`DROP TABLE "gifts"`);
  }
}
