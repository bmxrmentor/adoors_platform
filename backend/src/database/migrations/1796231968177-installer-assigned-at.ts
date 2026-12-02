import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cuándo se asignó el instalador de la orden (la fija solo el servidor al cambiar `installerId`). Sirve para marcar
 * "Nueva" en la agenda del instalador durante 48 h. Nula en las órdenes anteriores: ninguna sale como nueva.
 */
export class InstallerAssignedAt1796231968177 implements MigrationInterface {
  name = 'InstallerAssignedAt1796231968177';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" ADD "installerAssignedAt" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "installerAssignedAt"`);
  }
}
