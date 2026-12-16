import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { DataSourceConfig } from '../config/data.source';
import { ActivityService } from '../audit/activity.service';
import { ActivityLogEntity } from '../audit/entities/activity_log.entity';
import { ClientEntity } from '../clients/entities/client.entity';
import { ClientsService } from '../clients/clients.service';
import { CollectionsService } from '../collections/collections.service';
import { DashboardsService } from '../dashboards/dashboards.service';
import { InstallationEvidenceEntity } from '../evidence/entities/installation_evidence.entity';
import { FinanceService } from '../finance/finance.service';
import { FollowUpEntity } from '../maintenance/entities/follow_up.entity';
import { MaintenanceService } from '../maintenance/maintenance.service';
import { OrderEntity } from '../orders/entities/order.entity';
import { OrderCostEntity } from '../orders/entities/order_cost.entity';
import { OrdersService } from '../orders/orders.service';
import { AppSettingEntity } from '../settings/entities/app_setting.entity';
import { SettingsService } from '../settings/settings.service';
import { UserEntity } from '../users/entities/user.entity';

/**
 * Conexión SOLO LECTURA del conector MCP, aparte de la de la app:
 *  1. Usuario de Postgres propio (MCP_DB_USER, solo SELECT) cuando está configurado.
 *  2. Siempre, la sesión arranca con default_transaction_read_only=on: Postgres rechaza cualquier
 *     INSERT/UPDATE/DELETE aunque el código lo intentara.
 * Sin migraciones ni synchronize. Pool chico: son 2 usuarios.
 */
export const readonlyDataSource = (config: ConfigService) =>
  new DataSource({
    ...(DataSourceConfig as object),
    name: 'mcp-readonly',
    username: config.get('MCP_DB_USER') || config.get('DB_USER'),
    password: config.get('MCP_DB_USER') ? config.get('MCP_DB_PASSWORD') : config.get('DB_PASSWORD'),
    migrationsRun: false,
    migrations: [],
    synchronize: false,
    extra: { max: 3, options: '-c default_transaction_read_only=on -c statement_timeout=15000' },
  } as never);

/**
 * Los mismos servicios de lectura de la plataforma (mismos números que el panel), armados sobre la conexión
 * de solo lectura. Archivos no se usan: el conector no entrega fotos ni PDFs.
 */
export const readonlyServices = (ds: DataSource) => {
  const repo = <T>(e: new () => T) => ds.getRepository(e as never) as never;
  const settings = new SettingsService(repo(AppSettingEntity));
  const activity = new ActivityService(repo(ActivityLogEntity));
  const noFiles = new Proxy({}, { get: () => () => { throw new Error('El conector no entrega archivos'); } }) as never;
  return {
    ds,
    settings,
    activity,
    orders: new OrdersService(repo(OrderEntity), repo(OrderCostEntity), repo(UserEntity), ds, activity, noFiles),
    dashboards: new DashboardsService(repo(OrderEntity), repo(UserEntity), repo(InstallationEvidenceEntity), settings),
    finance: new FinanceService(ds, activity),
    collections: new CollectionsService(repo(OrderEntity), repo(OrderCostEntity)),
    maintenance: new MaintenanceService(repo(OrderEntity), repo(FollowUpEntity), repo(InstallationEvidenceEntity), repo(UserEntity), ds, activity, settings),
    clients: new ClientsService(repo(ClientEntity), repo(UserEntity)),
  };
};

export type ReadonlyServices = ReturnType<typeof readonlyServices>;

/** Inicializa una sola vez, en la primera consulta (si la base de solo lectura falla, la app sigue funcionando). */
export class ReadonlyDb {
  private readonly logger = new Logger('MCP-DB');
  private ready: Promise<ReadonlyServices> | null = null;

  constructor(private readonly config: ConfigService) {}

  services(): Promise<ReadonlyServices> {
    this.ready ??= readonlyDataSource(this.config)
      .initialize()
      .then((ds) => {
        this.logger.log(`conexión de solo lectura lista (usuario ${this.config.get('MCP_DB_USER') ? 'MCP propio' : 'de la app, sesión read-only'})`);
        return readonlyServices(ds);
      })
      .catch((e) => {
        this.ready = null;
        throw e;
      });
    return this.ready;
  }
}
