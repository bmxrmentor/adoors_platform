import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reporte Semanal (`specs/reporte-semanal.md`): canal del prospecto y último contacto en la orden, y la tabla de
 * contactos registrados. Solo agrega columnas nulas y una tabla nueva: no toca datos existentes. Los datos de Lovable
 * (`canal_origen`, `ultimo_contacto`, `contactos_prospecto`) se cargan con `pnpm migrate:weekly`.
 */
export class WeeklyReport1796400000000 implements MigrationInterface {
  name = 'WeeklyReport1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."orders_prospect_channel_enum" AS ENUM('AD', 'RESCUE', 'REFERRAL', 'OWN')`);
    await queryRunner.query(`ALTER TABLE "orders" ADD "prospectChannel" "public"."orders_prospect_channel_enum"`);
    await queryRunner.query(`ALTER TABLE "orders" ADD "lastContactAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`CREATE TYPE "public"."prospect_contacts_medium_enum" AS ENUM('CALL', 'WHATSAPP', 'VISIT', 'EMAIL', 'OTHER')`);
    await queryRunner.query(
      `CREATE TABLE "prospect_contacts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "userName" character varying(120), "medium" "public"."prospect_contacts_medium_enum" NOT NULL, "note" text, "orderId" uuid NOT NULL, "userId" uuid, CONSTRAINT "PK_prospect_contacts_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_prospect_contacts_order" ON "prospect_contacts" ("orderId") `);
    await queryRunner.query(`ALTER TABLE "prospect_contacts" ADD CONSTRAINT "FK_8f282dfb56ecad039d73b072bd0" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "prospect_contacts" ADD CONSTRAINT "FK_2b4dfc23285a5ee42268e4083ef" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "prospect_contacts" DROP CONSTRAINT "FK_2b4dfc23285a5ee42268e4083ef"`);
    await queryRunner.query(`ALTER TABLE "prospect_contacts" DROP CONSTRAINT "FK_8f282dfb56ecad039d73b072bd0"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_prospect_contacts_order"`);
    await queryRunner.query(`DROP TABLE "prospect_contacts"`);
    await queryRunner.query(`DROP TYPE "public"."prospect_contacts_medium_enum"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "lastContactAt"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "prospectChannel"`);
    await queryRunner.query(`DROP TYPE "public"."orders_prospect_channel_enum"`);
  }
}
