import { join } from 'path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { DataSourceConfig } from './config/data.source';
import { EnvValidationSchema } from './config/env.validation';
import { MailModule } from './mail/mail.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { MaintenanceModule } from './maintenance/maintenance.module';
import { McpModule } from './mcp/mcp.module';
import { CollectionsModule } from './collections/collections.module';
import { DashboardsModule } from './dashboards/dashboards.module';
import { SettingsModule } from './settings/settings.module';
import { HealthModule } from './health/health.module';
import { ClientsModule } from './clients/clients.module';
import { OrdersModule } from './orders/orders.module';
import { FilesModule } from './files/files.module';
import { PaymentsModule } from './payments/payments.module';
import { DocumentsModule } from './documents/documents.module';
import { SurveysModule } from './surveys/surveys.module';
import { EvidenceModule } from './evidence/evidence.module';
import { FinanceModule } from './finance/finance.module';
import { AuditModule } from './audit/audit.module';
import { CsrfGuard } from './auth/guards/csrf.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: `.${process.env.NODE_ENV || 'local'}.env`,
      isGlobal: true,
      validationSchema: EnvValidationSchema,
    }),
    // La SPA (build de /frontend) se sirve desde aquí; todo lo que no sea /api cae al index.html
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'client'),
      // Express 5: comodines con nombre ({*path})
      exclude: ['/api/{*path}', '/docs{*path}', '/api-json', '/.well-known/{*path}'],
      serveStaticOptions: {
        setHeaders: (res, path) => {
          // El service worker y el manifiesto deben revalidarse siempre: si no, una versión vieja se queda días en el celular
          if (/(index\.html|sw\.js|manifest\.webmanifest)$/.test(path)) res.setHeader('Cache-Control', 'no-cache');
        },
      },
    }),
    // Límite general por IP para toda la API (los logins tienen uno más estricto)
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.THROTTLE_LIMIT ?? 120) }]),
    TypeOrmModule.forRoot(DataSourceConfig),
    MailModule,
    UsersModule,
    AuthModule,
    HealthModule,
    AuditModule,
    ClientsModule,
    FilesModule,
    OrdersModule,
    PaymentsModule,
    DocumentsModule,
    SurveysModule,
    EvidenceModule,
    FinanceModule,
    SettingsModule,
    DashboardsModule,
    CollectionsModule,
    MaintenanceModule,
    McpModule,
  ],
  providers: [
    // Orden: primero el límite de peticiones, luego CSRF
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AppModule {}
