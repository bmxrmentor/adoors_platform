import { MigrationInterface, QueryRunner } from 'typeorm';

/** Configuración del negocio editable por Dirección (meta mensual de ventas). */
export class AppSettings1795600000000 implements MigrationInterface {
  name = 'AppSettings1795600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "app_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "key" character varying(80) NOT NULL, "value" jsonb NOT NULL, CONSTRAINT "PK_4800b266ba790931744b3e53a74" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_app_settings_key" ON "app_settings" ("key") `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_app_settings_key"`);
    await queryRunner.query(`DROP TABLE "app_settings"`);
  }
}
