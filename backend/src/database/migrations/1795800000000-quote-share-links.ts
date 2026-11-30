import { MigrationInterface, QueryRunner } from 'typeorm';

/** Enlace con token firmado para las cotizaciones al cliente: solo se guarda el hash y el vencimiento. */
export class QuoteShareLinks1795800000000 implements MigrationInterface {
  name = 'QuoteShareLinks1795800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "client_quotes" ADD "shareTokenHash" character varying(64)`);
    await queryRunner.query(`ALTER TABLE "client_quotes" ADD "shareExpiresAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_client_quotes_share_hash" ON "client_quotes" ("shareTokenHash") WHERE "shareTokenHash" IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_client_quotes_share_hash"`);
    await queryRunner.query(`ALTER TABLE "client_quotes" DROP COLUMN "shareExpiresAt"`);
    await queryRunner.query(`ALTER TABLE "client_quotes" DROP COLUMN "shareTokenHash"`);
  }
}
