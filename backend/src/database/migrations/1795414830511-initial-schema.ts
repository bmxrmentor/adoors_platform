import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1795414830511 implements MigrationInterface {
    name = 'InitialSchema1795414830511'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('SUPERADMIN', 'DIRECTOR', 'ADMIN', 'SELLER', 'INSTALLER')`);
        await queryRunner.query(`CREATE TYPE "public"."users_status_enum" AS ENUM('ACTIVE', 'DISABLED')`);
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "email" character varying(160) NOT NULL, "passwordHash" character varying, "role" "public"."users_role_enum" NOT NULL, "status" "public"."users_status_enum" NOT NULL DEFAULT 'ACTIVE', "fullName" character varying(120) NOT NULL, "phone" character varying(20), "sessionVersion" integer NOT NULL DEFAULT '1', "failedAttempts" integer NOT NULL DEFAULT '0', "lockedUntil" TIMESTAMP WITH TIME ZONE, "lockCount" integer NOT NULL DEFAULT '0', "lastLoginAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_users_email" ON "users" ("email") `);
        await queryRunner.query(`CREATE TYPE "public"."password_tokens_purpose_enum" AS ENUM('RESET', 'INVITE')`);
        await queryRunner.query(`CREATE TABLE "password_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "tokenHash" character varying(64) NOT NULL, "purpose" "public"."password_tokens_purpose_enum" NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "usedAt" TIMESTAMP WITH TIME ZONE, "userId" uuid, CONSTRAINT "PK_816120c39410c02dabd34b8672b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_password_tokens_hash" ON "password_tokens" ("tokenHash") `);
        await queryRunner.query(`CREATE TABLE "clients" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "businessName" character varying(200) NOT NULL, "phone" character varying(30), "email" character varying(160), "address" text, "sellerId" uuid, CONSTRAINT "PK_f1ab7cf3a5714dbc6bb4e1c28a4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_clients_seller" ON "clients" ("sellerId") `);
        await queryRunner.query(`CREATE TYPE "public"."orders_service_type_enum" AS ENUM('EQUIPMENT_SALE', 'ACCESSORIES_SALE', 'MAINTENANCE')`);
        await queryRunner.query(`CREATE TYPE "public"."orders_status_enum" AS ENUM('NEW_CONTACT', 'WAITING_QUOTE', 'QUOTE_SENT', 'APPROVED', 'ON_ROUTE', 'INSTALLED', 'TO_COLLECT', 'PAID', 'CANCELLED', 'REJECTED')`);
        await queryRunner.query(`CREATE TYPE "public"."orders_prospect_origin_enum" AS ENUM('OWN', 'COMPANY')`);
        await queryRunner.query(`CREATE TYPE "public"."orders_rejection_reason_enum" AS ENUM('PRICE', 'LATER', 'DATES', 'OTHER_SUPPLIER', 'OUR_FAULT', 'NO_RESPONSE', 'OTHER')`);
        await queryRunner.query(`CREATE TABLE "orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "folio" character varying(24) NOT NULL, "requiredService" text NOT NULL, "serviceType" "public"."orders_service_type_enum" NOT NULL DEFAULT 'EQUIPMENT_SALE', "status" "public"."orders_status_enum" NOT NULL DEFAULT 'NEW_CONTACT', "quotedAmount" numeric(12,2), "downPayment" numeric(12,2) NOT NULL DEFAULT '0', "sellerCommission" numeric(12,2), "commissionPaid" boolean NOT NULL DEFAULT false, "prospectOrigin" "public"."orders_prospect_origin_enum" NOT NULL DEFAULT 'OWN', "isMerik" boolean NOT NULL DEFAULT false, "isWarranty" boolean NOT NULL DEFAULT false, "notes" text, "assignmentNotes" text, "installerNotes" text, "quotePdfKey" text, "rejectionReason" "public"."orders_rejection_reason_enum", "rejectionNote" text, "quoteSentAt" TIMESTAMP WITH TIME ZONE, "approvedAt" TIMESTAMP WITH TIME ZONE, "stageChangedAt" TIMESTAMP WITH TIME ZONE, "completedAt" TIMESTAMP WITH TIME ZONE, "paidAt" TIMESTAMP WITH TIME ZONE, "scheduledAt" TIMESTAMP WITH TIME ZONE, "arrivedAt" TIMESTAMP WITH TIME ZONE, "clientId" uuid NOT NULL, "sellerId" uuid, "installerId" uuid, CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_orders_folio" ON "orders" ("folio") `);
        await queryRunner.query(`CREATE INDEX "IDX_orders_seller" ON "orders" ("sellerId") `);
        await queryRunner.query(`CREATE INDEX "IDX_orders_status" ON "orders" ("status") `);
        await queryRunner.query(`CREATE INDEX "IDX_orders_installer_schedule" ON "orders" ("installerId", "scheduledAt") `);
        await queryRunner.query(`CREATE TABLE "order_costs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "materials" numeric(12,2) NOT NULL DEFAULT '0', "labor" numeric(12,2) NOT NULL DEFAULT '0', "commission" numeric(12,2) NOT NULL DEFAULT '0', "recordedBy" uuid, "orderId" uuid NOT NULL, CONSTRAINT "REL_4719179eb548823c3cc14da047" UNIQUE ("orderId"), CONSTRAINT "PK_02d596388a0416880bc79eed0a9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "surveys" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "equipmentTypes" text array NOT NULL DEFAULT '{}', "measurements" jsonb NOT NULL DEFAULT '[]', "sellerNotes" text, "photoKeys" text array NOT NULL DEFAULT '{}', "editedByAdmin" boolean NOT NULL DEFAULT false, "orderId" uuid NOT NULL, "createdBy" uuid, CONSTRAINT "PK_1b5e3d4aaeb2321ffa98498c971" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_surveys_order" ON "surveys" ("orderId") `);
        await queryRunner.query(`CREATE TABLE "installation_evidence" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "photoKeys" text array NOT NULL DEFAULT '{}', "beforePhotoKeys" text array NOT NULL DEFAULT '{}', "closingComments" text, "completedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "orderId" uuid NOT NULL, "installerId" uuid, CONSTRAINT "PK_b5e69466c5001ee0beaf1da1824" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_evidence_order" ON "installation_evidence" ("orderId") `);
        await queryRunner.query(`CREATE TYPE "public"."payment_reports_method_enum" AS ENUM('CASH', 'TRANSFER', 'CARD', 'CHECK', 'OTHER')`);
        await queryRunner.query(`CREATE TYPE "public"."payment_reports_status_enum" AS ENUM('PENDING', 'CONFIRMED', 'REJECTED')`);
        await queryRunner.query(`CREATE TABLE "payment_reports" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "amount" numeric(12,2) NOT NULL, "method" "public"."payment_reports_method_enum" NOT NULL DEFAULT 'CASH', "note" text, "receiptKey" text, "reportedByName" character varying(120), "status" "public"."payment_reports_status_enum" NOT NULL DEFAULT 'PENDING', "rejectionReason" text, "reviewedAt" TIMESTAMP WITH TIME ZONE, "orderId" uuid NOT NULL, "reportedBy" uuid, "reviewedBy" uuid, CONSTRAINT "PK_d4c0eb98092b7c41bd6d0af85f3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_payment_reports_order" ON "payment_reports" ("orderId") `);
        await queryRunner.query(`CREATE INDEX "IDX_payment_reports_pending" ON "payment_reports" ("status") WHERE "status" = 'PENDING'`);
        await queryRunner.query(`CREATE TYPE "public"."documents_category_enum" AS ENUM('CATALOGS', 'GUIDES', 'PRICES', 'OTHER')`);
        await queryRunner.query(`CREATE TABLE "documents" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "title" character varying(200) NOT NULL, "description" text, "category" "public"."documents_category_enum" NOT NULL DEFAULT 'CATALOGS', "fileKey" text NOT NULL, "fileName" text, "sizeBytes" bigint, "uploadedByName" character varying(120), "uploadedBy" uuid, CONSTRAINT "PK_ac51aa5181ee2036f5ca482857c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "client_quotes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fileName" text NOT NULL, "fileKey" text NOT NULL, "clientId" uuid NOT NULL, CONSTRAINT "PK_2794ab8e04a759f214748587615" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_client_quotes_client" ON "client_quotes" ("clientId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_client_quotes_key" ON "client_quotes" ("fileKey") `);
        await queryRunner.query(`CREATE TABLE "activity_log" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "action" character varying(120) NOT NULL, "orderId" uuid, "folio" character varying(24), "detail" jsonb, "userId" uuid, CONSTRAINT "PK_067d761e2956b77b14e534fd6f1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_activity_log_order" ON "activity_log" ("orderId") `);
        await queryRunner.query(`ALTER TABLE "password_tokens" ADD CONSTRAINT "FK_874c7469306420fa3fa4ebf1b02" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "clients" ADD CONSTRAINT "FK_d63ed57b862855dd94f26871014" FOREIGN KEY ("sellerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "orders" ADD CONSTRAINT "FK_1457f286d91f271313fded23e53" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "orders" ADD CONSTRAINT "FK_1c382880db667beb75d26c57873" FOREIGN KEY ("sellerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "orders" ADD CONSTRAINT "FK_fe3f51306577daf496605c9d7dc" FOREIGN KEY ("installerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "order_costs" ADD CONSTRAINT "FK_4719179eb548823c3cc14da047b" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "surveys" ADD CONSTRAINT "FK_1693e38fcc513e3ed1c4a08f753" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "surveys" ADD CONSTRAINT "FK_0e287721421e8c5bda5df7554ef" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "installation_evidence" ADD CONSTRAINT "FK_2479cbb7db8d540ce43dcf073c0" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "installation_evidence" ADD CONSTRAINT "FK_1469b6d2b27c5f218d650d89eca" FOREIGN KEY ("installerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payment_reports" ADD CONSTRAINT "FK_07e22bfd0b20deb685213a8539b" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payment_reports" ADD CONSTRAINT "FK_dd9d52428f75abd3d72c0ab6aa3" FOREIGN KEY ("reportedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "payment_reports" ADD CONSTRAINT "FK_70660c7cee78c9457629f66a4b6" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "documents" ADD CONSTRAINT "FK_236dfbbac76eceda26294a645de" FOREIGN KEY ("uploadedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "client_quotes" ADD CONSTRAINT "FK_4ec4ecc956c52e76adfab049851" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "client_quotes" DROP CONSTRAINT "FK_4ec4ecc956c52e76adfab049851"`);
        await queryRunner.query(`ALTER TABLE "documents" DROP CONSTRAINT "FK_236dfbbac76eceda26294a645de"`);
        await queryRunner.query(`ALTER TABLE "payment_reports" DROP CONSTRAINT "FK_70660c7cee78c9457629f66a4b6"`);
        await queryRunner.query(`ALTER TABLE "payment_reports" DROP CONSTRAINT "FK_dd9d52428f75abd3d72c0ab6aa3"`);
        await queryRunner.query(`ALTER TABLE "payment_reports" DROP CONSTRAINT "FK_07e22bfd0b20deb685213a8539b"`);
        await queryRunner.query(`ALTER TABLE "installation_evidence" DROP CONSTRAINT "FK_1469b6d2b27c5f218d650d89eca"`);
        await queryRunner.query(`ALTER TABLE "installation_evidence" DROP CONSTRAINT "FK_2479cbb7db8d540ce43dcf073c0"`);
        await queryRunner.query(`ALTER TABLE "surveys" DROP CONSTRAINT "FK_0e287721421e8c5bda5df7554ef"`);
        await queryRunner.query(`ALTER TABLE "surveys" DROP CONSTRAINT "FK_1693e38fcc513e3ed1c4a08f753"`);
        await queryRunner.query(`ALTER TABLE "order_costs" DROP CONSTRAINT "FK_4719179eb548823c3cc14da047b"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP CONSTRAINT "FK_fe3f51306577daf496605c9d7dc"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP CONSTRAINT "FK_1c382880db667beb75d26c57873"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP CONSTRAINT "FK_1457f286d91f271313fded23e53"`);
        await queryRunner.query(`ALTER TABLE "clients" DROP CONSTRAINT "FK_d63ed57b862855dd94f26871014"`);
        await queryRunner.query(`ALTER TABLE "password_tokens" DROP CONSTRAINT "FK_874c7469306420fa3fa4ebf1b02"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_activity_log_order"`);
        await queryRunner.query(`DROP TABLE "activity_log"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_client_quotes_key"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_client_quotes_client"`);
        await queryRunner.query(`DROP TABLE "client_quotes"`);
        await queryRunner.query(`DROP TABLE "documents"`);
        await queryRunner.query(`DROP TYPE "public"."documents_category_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_payment_reports_pending"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_payment_reports_order"`);
        await queryRunner.query(`DROP TABLE "payment_reports"`);
        await queryRunner.query(`DROP TYPE "public"."payment_reports_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."payment_reports_method_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_evidence_order"`);
        await queryRunner.query(`DROP TABLE "installation_evidence"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_surveys_order"`);
        await queryRunner.query(`DROP TABLE "surveys"`);
        await queryRunner.query(`DROP TABLE "order_costs"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_orders_installer_schedule"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_orders_status"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_orders_seller"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_orders_folio"`);
        await queryRunner.query(`DROP TABLE "orders"`);
        await queryRunner.query(`DROP TYPE "public"."orders_rejection_reason_enum"`);
        await queryRunner.query(`DROP TYPE "public"."orders_prospect_origin_enum"`);
        await queryRunner.query(`DROP TYPE "public"."orders_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."orders_service_type_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_clients_seller"`);
        await queryRunner.query(`DROP TABLE "clients"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_password_tokens_hash"`);
        await queryRunner.query(`DROP TABLE "password_tokens"`);
        await queryRunner.query(`DROP TYPE "public"."password_tokens_purpose_enum"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_users_email"`);
        await queryRunner.query(`DROP TABLE "users"`);
        await queryRunner.query(`DROP TYPE "public"."users_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum"`);
    }

}
