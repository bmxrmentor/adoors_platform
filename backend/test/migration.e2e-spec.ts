/**
 * Migración de datos de Supabase contra PostgreSQL real (base `adoors_test`).
 * Se prueba la corrida real, el ensayo (rollback) y la negativa a correr sobre una base con datos.
 */
import { DataSource } from 'typeorm';
import { AppDS } from '../src/config/data.source';
import { ROLES } from '../src/constants/roles';
import { ORDER_STATUS, SERVICE_TYPE } from '../src/constants/orders';
import { parseExport } from '../src/migration/legacy';
import { formatReport, runMigration } from '../src/migration/run';
import { OrderEntity } from '../src/orders/entities/order.entity';
import { OrderCostEntity } from '../src/orders/entities/order_cost.entity';
import { ProspectContactEntity } from '../src/orders/entities/prospect_contact.entity';
import { backfillWeekly } from '../src/migration/weekly-backfill';
import { SurveyEntity } from '../src/surveys/entities/survey.entity';
import { UserEntity } from '../src/users/entities/user.entity';
import { InstallationEvidenceEntity } from '../src/evidence/entities/installation_evidence.entity';
import { PaymentReportEntity } from '../src/payments/entities/payment_report.entity';
import { DocumentEntity } from '../src/documents/entities/document.entity';
import { resetDatabase } from './helpers';
import { HASH, USERS, asCsv, buildExport } from './fixtures/supabase-export';

class DryRun extends Error {}

describe('Migración desde Supabase (e2e)', () => {
  let ds: DataSource;

  beforeAll(async () => {
    await resetDatabase();
    ds = AppDS;
    await ds.initialize();
    await ds.runMigrations();
  });
  afterAll(async () => ds.destroy());

  const wipe = async () => {
    await ds.query('TRUNCATE users, clients, orders, order_costs, surveys, installation_evidence, payment_reports, documents, client_quotes, activity_log, password_tokens CASCADE');
  };

  it('el CSV del SQL Editor se lee igual que el JSON', () => {
    const data = buildExport();
    expect(parseExport(asCsv(data)).ordenes).toHaveLength(data.ordenes.length);
    expect(parseExport(JSON.stringify(data)).clientes).toHaveLength(2);
    expect(() => parseExport('{"auth_users":[]}')).toThrow(/Faltan tablas/);
  });

  it('ensayo: hace todo y no deja nada guardado', async () => {
    await expect(
      ds.transaction(async (m) => {
        const report = await runMigration(m, buildExport());
        expect(report.counts.find((c) => c.table === 'orders')).toEqual({ table: 'orders', source: 4, migrated: 3 });
        throw new DryRun();
      }),
    ).rejects.toBeInstanceOf(DryRun);
    expect(await ds.getRepository(UserEntity).count()).toBe(0);
  });

  describe('corrida real', () => {
    let report: Awaited<ReturnType<typeof runMigration>>;

    beforeAll(async () => {
      await wipe();
      report = await ds.transaction((m) => runMigration(m, parseExport(asCsv(buildExport())), new Date('2026-11-23T00:00:00Z')));
    });

    it('usuarios: conserva id y bcrypt, un solo rol, baja y sin rol', async () => {
      const users = await ds.getRepository(UserEntity).createQueryBuilder('u').addSelect('u.passwordHash').orderBy('u.email').getMany();
      expect(users.map((u) => u.email)).toEqual(['admin@adoors.mx', 'baja@adoors.mx', 'director@adoors.mx', 'doble@adoors.mx', 'jorge@adoors.mx', 'marcia@adoors.mx']);
      const director = users.find((u) => u.id === USERS.director)!;
      expect(director.passwordHash).toBe(HASH);
      expect(director.fullName).toBe('Dirección Adoors');
      expect(users.find((u) => u.id === USERS.doble)!.role).toBe(ROLES.ADMIN);
      expect(users.find((u) => u.id === USERS.banned)!.status).toBe('DISABLED');
      expect(users.find((u) => u.id === USERS.admin)!.fullName).toBe('admin');
      expect(report.doubleRoles).toEqual([{ email: 'doble@adoors.mx', roles: ['SELLER', 'ADMIN'], chosen: 'ADMIN' }]);
      expect(report.warnings.some((w) => w.message.includes('no tiene rol'))).toBe(true);
    });

    it('órdenes: etapas normalizadas, fechas reales conservadas y huérfana omitida', async () => {
      const orders = await ds.getRepository(OrderEntity).find({ relations: { seller: true, installer: true, client: true }, order: { folio: 'ASC' } });
      expect(orders.map((o) => o.folio)).toEqual(['ORD-261101-A1B2', 'ORD-261102-C3D4', 'ORD-261103-E5F6']);
      const [paid, maint, rejected] = orders;
      expect(paid.status).toBe(ORDER_STATUS.PAID);
      expect(paid.quotedAmount).toBe(20000);
      expect(paid.downPayment).toBe(20000);
      expect(paid.isMerik).toBe(true);
      expect(paid.paidAt!.toISOString()).toBe('2026-11-18T10:00:00.000Z');
      expect(paid.approvedAt!.toISOString()).toBe('2026-11-05T10:00:00.000Z');
      expect(paid.createdAt.toISOString()).toBe('2026-11-01T12:00:00.000Z');
      expect(paid.updatedAt.toISOString()).toBe('2026-11-18T10:00:00.000Z');
      expect(paid.quotePdfKey).toBe('order-quotes/ORD-261101-A1B2/1730000000000.pdf');
      expect(paid.seller!.id).toBe(USERS.seller);
      expect(maint.status).toBe(ORDER_STATUS.APPROVED); // por_asignar
      expect(maint.serviceType).toBe(SERVICE_TYPE.MAINTENANCE);
      expect(maint.prospectOrigin).toBe('COMPANY');
      expect(maint.downPayment).toBe(0);
      expect(rejected.status).toBe(ORDER_STATUS.REJECTED);
      expect(rejected.rejectionReason).toBe('PRICE');
      expect(rejected.installer).toBeNull(); // instalador que no existe
      expect(rejected.quotePdfKey).toBeNull(); // URL ajena
      expect(report.warnings.some((w) => w.message.includes('su cliente no existe'))).toBe(true);
    });

    it('costos: solo las órdenes con costos registrados, y la utilidad coincide con la del origen', async () => {
      const costs = await ds.getRepository(OrderCostEntity).find({ relations: { order: true } });
      expect(costs).toHaveLength(1);
      expect(costs[0]).toMatchObject({ materials: 8000, labor: 3000, commission: 800 });
      expect(report.profitMismatches).toEqual([]);
    });

    it('levantamientos: el formato viejo se vuelca a equipos y medidas', async () => {
      const surveys = await ds.getRepository(SurveyEntity).find({ order: { createdAt: 'ASC' } });
      expect(surveys[0].measurements).toEqual([{ width: '4', height: '3', equipment: 'Puerta seccional' }]);
      expect(surveys[0].editedByAdmin).toBe(true);
      expect(surveys[1].equipmentTypes).toEqual(['Cortina enrollable']);
      expect(surveys[1].measurements).toEqual([{ width: '5.00', height: '2.50', equipment: '' }]);
    });

    it('evidencias: fotos como claves (también desde URL) y la columna vieja como respaldo', async () => {
      const ev = await ds.getRepository(InstallationEvidenceEntity).find({ order: { completedAt: 'ASC' } });
      expect(ev[0].photoKeys).toEqual([`evidencias/00000000-0000-4000-8000-000000000200/1.webp`, `evidencias/00000000-0000-4000-8000-000000000200/2.webp`]);
      expect(ev[0].beforePhotoKeys).toHaveLength(1);
      expect(ev[1].photoKeys).toEqual([`evidencias/00000000-0000-4000-8000-000000000201/solo.jpg`]);
    });

    it('abonos, documentos y archivos', async () => {
      const [abono] = await ds.getRepository(PaymentReportEntity).find();
      expect(abono).toMatchObject({ amount: 5000, method: 'TRANSFER', status: 'CONFIRMED' });
      const docs = await ds.getRepository(DocumentEntity).find();
      expect(docs).toHaveLength(1); // la guía fija /docs/… se queda en el front
      expect(docs[0]).toMatchObject({ fileKey: 'documents/abc.pdf', category: 'PRICES', sizeBytes: 123456 });
      const targets = report.files.map((f) => f.targetKey);
      expect(targets).toEqual(expect.arrayContaining(['order-quotes/ORD-261101-A1B2/1730000000000.pdf', 'documents/abc.pdf']));
      expect(targets.some((t) => t.startsWith('client-quotes/'))).toBe(true);
      expect(new Set(targets).size).toBe(targets.length);
      expect(formatReport(report)).toContain('orders');
    });

    it('Reporte Semanal: canal, último contacto y contactos (medio desconocido → Otro; huérfano omitido)', async () => {
      const [paid, maint, rejected] = await ds.getRepository(OrderEntity).find({ order: { folio: 'ASC' } });
      expect(paid.prospectChannel).toBe('OWN');
      // `ultimo_contacto` del 20-nov, pero su contacto del 26-nov es más reciente
      expect(paid.lastContactAt!.toISOString()).toBe('2026-11-26T17:00:00.000Z');
      expect(maint.prospectChannel).toBeNull(); // exportación sin esas columnas
      expect(rejected.prospectChannel).toBe('AD'); // "Anuncio" sin importar mayúsculas
      const contacts = await ds.getRepository(ProspectContactEntity).find({ relations: { order: true, user: true }, order: { createdAt: 'ASC' } });
      expect(contacts.map((c) => [c.order.id, c.medium, c.note, c.user?.id ?? null, c.userName])).toEqual([
        [paid.id, 'WHATSAPP', 'Le marco el viernes', USERS.seller, 'Vendedor Uno'],
        [rejected.id, 'OTHER', null, null, 'Ya no está'],
      ]);
      expect(report.counts.find((c) => c.table === 'prospect_contacts')).toEqual({ table: 'prospect_contacts', source: 3, migrated: 2 });
    });

    it('se niega a correr sobre una base con datos', async () => {
      await expect(ds.transaction((m) => runMigration(m, buildExport()))).rejects.toThrow(/ya tiene datos/);
    });
  });

  describe('relleno del Reporte Semanal sobre una base ya migrada (pnpm migrate:weekly)', () => {
    beforeAll(async () => {
      await wipe();
      // El corte corrió con una exportación (y un código) sin canal, último contacto ni contactos
      const old = buildExport();
      old.ordenes.forEach((o) => { delete o.canal_origen; delete o.ultimo_contacto; });
      delete old.contactos_prospecto;
      await ds.transaction((m) => runMigration(m, old, new Date('2026-11-23T00:00:00Z')));
      // Después del corte alguien ya capturó el canal de la orden rechazada en la plataforma nueva
      await ds.query(`UPDATE orders SET "prospectChannel" = 'REFERRAL' WHERE folio = 'ORD-261103-E5F6'`);
    });

    it('llena lo vacío, no pisa lo capturado, conserva updatedAt y se puede repetir sin duplicar', async () => {
      const first = await ds.transaction((m) => backfillWeekly(m, buildExport()));
      expect(first).toMatchObject({ channels: 1, lastContacts: 1, contacts: 2, skippedContacts: 0 });
      const [paid, , rejected] = await ds.getRepository(OrderEntity).find({ order: { folio: 'ASC' } });
      expect(paid.prospectChannel).toBe('OWN');
      // El contacto del 26-nov es posterior al `ultimo_contacto` del 20-nov: manda el más reciente
      expect(paid.lastContactAt!.toISOString()).toBe('2026-11-26T17:00:00.000Z');
      expect(paid.updatedAt.toISOString()).toBe('2026-11-18T10:00:00.000Z');
      expect(rejected.prospectChannel).toBe('REFERRAL');

      const again = await ds.transaction((m) => backfillWeekly(m, buildExport()));
      expect(again).toMatchObject({ channels: 0, lastContacts: 0, contacts: 0, skippedContacts: 2 });
      expect(await ds.getRepository(ProspectContactEntity).count()).toBe(2);
    });
  });
});
