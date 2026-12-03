import { EntityManager, EntityTarget } from 'typeorm';
import { ActivityLogEntity } from '../audit/entities/activity_log.entity';
import { ClientEntity } from '../clients/entities/client.entity';
import { ClientQuoteEntity } from '../documents/entities/client_quote.entity';
import { DocumentEntity } from '../documents/entities/document.entity';
import { InstallationEvidenceEntity } from '../evidence/entities/installation_evidence.entity';
import { OrderEntity } from '../orders/entities/order.entity';
import { OrderCostEntity } from '../orders/entities/order_cost.entity';
import { ProspectContactEntity } from '../orders/entities/prospect_contact.entity';
import { PaymentReportEntity } from '../payments/entities/payment_report.entity';
import { SurveyEntity } from '../surveys/entities/survey.entity';
import { UserEntity } from '../users/entities/user.entity';
import { LegacyExport } from './legacy';
import {
  Collector, DoubleRole, mapActivityLog, mapClientQuotes, mapClients, mapDocuments, mapEvidence, mapOrders,
  mapPayments, mapProspectContacts, mapSurveys, mapUsers, RoleOverrides,
} from './mappers';

export interface MigrationReport {
  /** origen → destino por tabla */
  counts: Array<{ table: string; source: number; migrated: number }>;
  doubleRoles: DoubleRole[];
  profitMismatches: Array<{ folio: string; legacy: number; computed: number }>;
  warnings: Array<{ table: string; id: string; message: string }>;
  files: Array<{ bucket: string; sourcePath: string; targetKey: string }>;
}

const CHUNK = 100;

const insert = async (m: EntityManager, entity: EntityTarget<object>, rows: object[]) => {
  for (let i = 0; i < rows.length; i += CHUNK) {
    // `insert` (no `save`) respeta los ids y las fechas originales
    await m.getRepository(entity).insert(rows.slice(i, i + CHUNK) as never);
  }
};

/**
 * Vuelca la exportación de Supabase en la base nueva. Corre DENTRO de la transacción que le pasa el
 * llamador (que decide si hace commit o rollback). Se niega a correr si la base ya tiene datos.
 */
export const runMigration = async (
  m: EntityManager,
  src: LegacyExport,
  now = new Date(),
  overrides: RoleOverrides = {},
): Promise<MigrationReport> => {
  const existing = await m.getRepository(UserEntity).count();
  const orders = await m.getRepository(OrderEntity).count();
  if (existing > 0 || orders > 0) {
    throw new Error(
      `La base ya tiene datos (${existing} usuarios, ${orders} órdenes). Corre la migración sobre una base vacía: ` +
        'aplica las migraciones con `pnpm m:run` y NO arranques la app antes (crearía al Director inicial).',
    );
  }

  const c = new Collector();
  const users = mapUsers(src, c, now, overrides);
  const userIds = new Set(users.rows.map((u) => u.id));
  const clients = mapClients(src, userIds, c);
  const clientIds = new Set(clients.map((x) => x.id));
  const ord = mapOrders(src, userIds, clientIds, c);
  const orderIds = new Set(ord.orders.map((o) => o.id));
  const surveys = mapSurveys(src, orderIds, userIds, c);
  const evidence = mapEvidence(src, orderIds, userIds, c);
  const payments = mapPayments(src, orderIds, userIds, c);
  const documents = mapDocuments(src, userIds, c);
  const quotes = mapClientQuotes(src, clientIds, c);
  const log = mapActivityLog(src);
  const contacts = mapProspectContacts(src, orderIds, userIds, c);
  // El último contacto real es el más reciente entre `ultimo_contacto` y los contactos registrados
  for (const o of ord.orders) {
    for (const x of contacts) if (x.order.id === o.id && (!o.lastContactAt || o.lastContactAt < x.createdAt)) o.lastContactAt = x.createdAt;
  }

  await insert(m, UserEntity, users.rows);
  await insert(m, ClientEntity, clients);
  await insert(m, OrderEntity, ord.orders);
  await insert(m, OrderCostEntity, ord.costs);
  await insert(m, SurveyEntity, surveys);
  await insert(m, InstallationEvidenceEntity, evidence);
  await insert(m, PaymentReportEntity, payments);
  await insert(m, DocumentEntity, documents);
  await insert(m, ClientQuoteEntity, quotes);
  await insert(m, ActivityLogEntity, log);
  await insert(m, ProspectContactEntity, contacts);

  // Verificación: lo que hay en la base debe ser lo que se mandó insertar
  const plan: Array<[string, number, number, EntityTarget<object>]> = [
    ['users', src.auth_users.length, users.rows.length, UserEntity],
    ['clients', src.clientes.length, clients.length, ClientEntity],
    ['orders', src.ordenes.length, ord.orders.length, OrderEntity],
    ['order_costs', src.ordenes.filter((o) => o.costos_registrados).length, ord.costs.length, OrderCostEntity],
    ['surveys', src.levantamientos.length, surveys.length, SurveyEntity],
    ['installation_evidence', src.evidencias_instalacion.length, evidence.length, InstallationEvidenceEntity],
    ['payment_reports', src.abonos_reportados.length, payments.length, PaymentReportEntity],
    ['documents', src.catalogos.length, documents.length, DocumentEntity],
    ['client_quotes', src.cotizaciones.length, quotes.length, ClientQuoteEntity],
    ['activity_log', src.historial_actividad.length, log.length, ActivityLogEntity],
    ['prospect_contacts', src.contactos_prospecto?.length ?? 0, contacts.length, ProspectContactEntity],
  ];
  const counts: MigrationReport['counts'] = [];
  for (const [table, source, planned, entity] of plan) {
    const inDb = await m.getRepository(entity).count();
    if (inDb !== planned) throw new Error(`${table}: se mandaron ${planned} filas y la base tiene ${inDb}`);
    counts.push({ table, source, migrated: inDb });
  }

  return {
    counts,
    doubleRoles: users.doubleRoles,
    profitMismatches: ord.mismatches,
    warnings: c.warnings,
    files: [...c.files.values()],
  };
};

/** Texto del reporte para la terminal. */
export const formatReport = (r: MigrationReport): string => {
  const lines: string[] = ['', 'TABLA                    ORIGEN  MIGRADAS'];
  for (const x of r.counts) lines.push(`${x.table.padEnd(24)} ${String(x.source).padStart(6)}  ${String(x.migrated).padStart(8)}${x.source !== x.migrated ? '  ← distinto' : ''}`);
  lines.push('', `Archivos referenciados: ${r.files.length}`);
  if (r.doubleRoles.length) {
    lines.push('', 'USUARIOS CON ROL DOBLE (confirmar con el cliente):');
    for (const d of r.doubleRoles) lines.push(`  ${d.email}: ${d.roles.join(' + ')} → se queda ${d.chosen}`);
  }
  lines.push('', r.profitMismatches.length ? `⚠ UTILIDAD DISTINTA en ${r.profitMismatches.length} órdenes:` : '✓ La utilidad calculada coincide con utilidad_bruta del origen en todas las órdenes con costos');
  for (const x of r.profitMismatches) lines.push(`  ${x.folio}: origen ${x.legacy} · nuevo ${x.computed}`);
  lines.push('', `Advertencias: ${r.warnings.length}`);
  for (const w of r.warnings.slice(0, 50)) lines.push(`  [${w.table}] ${w.id}: ${w.message}`);
  if (r.warnings.length > 50) lines.push(`  … y ${r.warnings.length - 50} más (están en el reporte JSON)`);
  return lines.join('\n');
};
