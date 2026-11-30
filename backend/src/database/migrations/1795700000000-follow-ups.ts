import { MigrationInterface, QueryRunner } from 'typeorm';

/** Seguimiento de mantenimientos: marca "contactado" por orden instalada. */
export class FollowUps1795700000000 implements MigrationInterface {
  name = 'FollowUps1795700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "follow_ups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "contactedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "contactedBy" uuid, "note" text, "orderId" uuid NOT NULL, CONSTRAINT "REL_ff8e6f4b5d87a0f2c3912f42fb" UNIQUE ("orderId"), CONSTRAINT "PK_d510aabdff2ec7fdc67a1092157" PRIMARY KEY ("id"))`);
    await queryRunner.query(`ALTER TABLE "follow_ups" ADD CONSTRAINT "FK_ff8e6f4b5d87a0f2c3912f42fb2" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "follow_ups" DROP CONSTRAINT "FK_ff8e6f4b5d87a0f2c3912f42fb2"`);
    await queryRunner.query(`DROP TABLE "follow_ups"`);
  }
}
