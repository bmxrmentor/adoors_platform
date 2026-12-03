import { ConfigModule, ConfigService } from '@nestjs/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { UserEntity } from '../users/entities/user.entity';
import { PasswordTokenEntity } from '../users/entities/password_token.entity';
import { ClientEntity } from '../clients/entities/client.entity';
import { OrderEntity } from '../orders/entities/order.entity';
import { OrderCostEntity } from '../orders/entities/order_cost.entity';
import { ProspectContactEntity } from '../orders/entities/prospect_contact.entity';
import { SurveyEntity } from '../surveys/entities/survey.entity';
import { InstallationEvidenceEntity } from '../evidence/entities/installation_evidence.entity';
import { PaymentReportEntity } from '../payments/entities/payment_report.entity';
import { DocumentEntity } from '../documents/entities/document.entity';
import { ClientQuoteEntity } from '../documents/entities/client_quote.entity';
import { ActivityLogEntity } from '../audit/entities/activity_log.entity';
import { AppSettingEntity } from '../settings/entities/app_setting.entity';
import { FollowUpEntity } from '../maintenance/entities/follow_up.entity';

ConfigModule.forRoot({
  envFilePath: `.${process.env.NODE_ENV || 'local'}.env`,
});

const configService = new ConfigService();

export const ENTITIES = [
  UserEntity,
  PasswordTokenEntity,
  ClientEntity,
  OrderEntity,
  OrderCostEntity,
  ProspectContactEntity,
  SurveyEntity,
  InstallationEvidenceEntity,
  PaymentReportEntity,
  DocumentEntity,
  ClientQuoteEntity,
  ActivityLogEntity,
  AppSettingEntity,
  FollowUpEntity,
];

export const DataSourceConfig: DataSourceOptions = {
  type: 'postgres',
  host: configService.get('DB_HOST'),
  port: Number(configService.get('DB_PORT') ?? 5432),
  username: configService.get('DB_USER'),
  password: configService.get('DB_PASSWORD'),
  database: configService.get('DB_NAME'),
  ssl: String(configService.get('DB_SSL')) === 'true' ? { rejectUnauthorized: false } : false,
  entities: ENTITIES,
  migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
  migrationsRun: true,
  // Solo para desarrollo rápido. Lo normal es usar migraciones (pnpm m:gen).
  synchronize: String(configService.get('DB_SYNC')) === 'true',
  logging: false,
  namingStrategy: new SnakeNamingStrategy(),
};

export const AppDS = new DataSource(DataSourceConfig);
