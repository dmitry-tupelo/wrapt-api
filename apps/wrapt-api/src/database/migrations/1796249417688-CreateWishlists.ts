import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWishlists1796249417688 implements MigrationInterface {
  name = 'CreateWishlists1796249417688';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "wishlists" ("id" uuid NOT NULL DEFAULT uuidv7(), "owner_id" uuid NOT NULL, "title" text NOT NULL, "description" text, "occasion" text NOT NULL DEFAULT 'other', "event_date" date, "visibility" text NOT NULL DEFAULT 'private', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_wishlists_visibility" CHECK ("visibility" IN ('private', 'link', 'public')), CONSTRAINT "CHK_wishlists_occasion" CHECK ("occasion" IN ('birthday', 'wedding', 'newYear', 'other')), CONSTRAINT "PK_d0a37f2848c5d268d315325f359" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8191b4887102f585456f703a93" ON "wishlists"  ("owner_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "wishlists" ADD CONSTRAINT "FK_8191b4887102f585456f703a930" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "wishlists" DROP CONSTRAINT "FK_8191b4887102f585456f703a930"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8191b4887102f585456f703a93"`,
    );
    await queryRunner.query(`DROP TABLE "wishlists"`);
  }
}
