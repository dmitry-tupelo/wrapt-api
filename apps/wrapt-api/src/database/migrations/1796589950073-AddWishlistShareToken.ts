import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWishlistShareToken1796589950073 implements MigrationInterface {
  name = 'AddWishlistShareToken1796589950073';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "wishlists" ADD "share_token" text`);
    await queryRunner.query(
      `ALTER TABLE "wishlists" ADD CONSTRAINT "UQ_5ab1233df810af094b875b7e796" UNIQUE ("share_token")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "wishlists" DROP CONSTRAINT "UQ_5ab1233df810af094b875b7e796"`,
    );
    await queryRunner.query(
      `ALTER TABLE "wishlists" DROP COLUMN "share_token"`,
    );
  }
}
