import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Soft delete de usuarios (decidido el 2026-11-29). El rol SUPERADMIN ya viene en el enum del esquema inicial
 * (esa migración nunca se aplicó fuera de pruebas, así que se corrigió en su lugar para conservar el orden del enum).
 */
export class UsersSoftDelete1795500000000 implements MigrationInterface {
  name = 'UsersSoftDelete1795500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "deletedAt" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "deletedAt"`);
  }
}
