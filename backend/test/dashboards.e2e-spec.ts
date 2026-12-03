/**
 * Dashboards contra PostgreSQL real: alcance por rol (Administración no entra a lo de Dirección), cifras calculadas
 * en el servidor, meta configurable y que ninguna respuesta traiga costos ni utilidad.
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { InstallationEvidenceEntity } from '../src/evidence/entities/installation_evidence.entity';
import { Agent, CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, withChannel } from './helpers';

describe('Dashboards (e2e)', () => {
  let app: NestExpressApplication;
  let root: Agent, director: Agent, admin: Agent, seller: Agent, other: Agent, installer: Agent;
  let sellerId: string, installerId: string, adminId: string;

  const post = (a: Agent, url: string, body: Record<string, unknown> = {}) => a.post(url).set(CSRF).send(withChannel(url, body));
  const patch = (a: Agent, url: string, body: object) => a.patch(url).set(CSRF).send(body);
  const put = (a: Agent, url: string, body: object) => a.put(url).set(CSRF).send(body);
  const me = async (a: Agent) => (await a.get('/api/auth/me')).body.user.id as string;

  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
    root = await loginAs(app, SUPERADMIN);
    director = await createStaff(app, root, 'dir@adoors.test', 'DIRECTOR');
    admin = await createStaff(app, root, 'admin@adoors.test', 'ADMIN');
    seller = await createStaff(app, root, 'v1@adoors.test', 'SELLER');
    other = await createStaff(app, root, 'v2@adoors.test', 'SELLER');
    installer = await createStaff(app, root, 'inst@adoors.test', 'INSTALLER');
    [sellerId, installerId, adminId] = [await me(seller), await me(installer), await me(admin)];

    // Órdenes: una de la vendedora vendida y pagada con costos, otra enviada, una sin vendedor y una de la otra vendedora
    const o1 = (await post(seller, '/api/orders', { client: { businessName: 'Bodegas del Norte' }, requiredService: 'Puerta' })).body;
    await patch(admin, `/api/orders/${o1.id}`, { quotedAmount: 20000, installerId, sellerCommission: null });
    await post(admin, `/api/orders/${o1.id}/stage`, { status: 'APPROVED' });
    const o2 = (await post(seller, '/api/orders', { client: { businessName: 'Farmacia' }, requiredService: 'Cortina' })).body;
    await patch(admin, `/api/orders/${o2.id}`, { quotedAmount: 3000.5, quoteSentAt: new Date().toISOString() });
    await post(seller, `/api/orders/${o2.id}/stage`, { status: 'WAITING_QUOTE' });
    await post(seller, `/api/orders/${o2.id}/stage`, { status: 'QUOTE_SENT' });
    await post(admin, '/api/orders', { client: { businessName: 'Sin vendedor SA' }, requiredService: 'Lead de la empresa' });
    await post(other, '/api/orders', { client: { businessName: 'Cliente de Luis' }, requiredService: 'Otra cosa' });
    (global as any).o1 = o1.id;
  });
  afterAll(async () => app.close());

  describe('Resumen gerencial', () => {
    it('Administración lo ve; vendedor e instalador no (401)', async () => {
      await admin.get('/api/dashboard/overview').expect(200);
      await seller.get('/api/dashboard/overview').expect(401);
      await installer.get('/api/dashboard/overview').expect(401);
    });

    it('cuenta lo de hoy con sus filas: el desglose tiene exactamente las filas de la cifra', async () => {
      const { body } = await admin.get('/api/dashboard/overview').expect(200);
      const t = body.operational.today;
      expect(t.newContacts.count).toBe(1); // solo el lead SIN vendedor
      expect(t.newContacts.rows).toHaveLength(1);
      expect(t.newContacts.rows[0].clientName).toBe('Sin vendedor SA');
      expect(t.quotesSent.count).toBe(1);
      expect(t.quotesSent.amount).toBe(3000.5);
      expect(t.withoutTechnician.count).toBe(0); // la aprobada ya tiene instalador
      for (const card of Object.values<any>(t)) expect(card.rows).toHaveLength(card.count);
      expect(body.operational.month.quotesSent.count).toBe(1);
    });

    it('cotizado / vendido / cobrado y balance salen del servidor, en centavos exactos', async () => {
      const { body } = await admin.get('/api/dashboard/overview').expect(200);
      expect(body.finance.GLOBAL.sold.total).toBe(20000); // la aprobada
      expect(body.finance.GLOBAL.quoted.total).toBe(3000.5); // la cotización enviada
      expect(body.balance).toEqual({ grand: 20000, sales: 20000, maintenance: 0 });
      expect(body.finance.GLOBAL.sold.rows).toHaveLength(body.finance.GLOBAL.sold.count);
      expect(body.activeInstallations).toEqual([]); // nada está en ruta
    });

    it('un periodo pasado no incluye lo de hoy; fechas inválidas o invertidas → 400', async () => {
      const past = (await admin.get('/api/dashboard/overview?from=2020-01-01&to=2020-01-31').expect(200)).body;
      expect(past.balance.grand).toBe(0);
      expect(past.operational.period.quotesSent.count).toBe(0);
      expect(past.operational.today.quotesSent.count).toBe(1); // "hoy" ignora el selector
      await admin.get('/api/dashboard/overview?from=2020-02-31&to=2020-03-01').expect(400);
      await admin.get('/api/dashboard/overview?from=2026-11-10&to=2026-11-05').expect(400);
      await admin.get('/api/dashboard/overview?from=ayer').expect(400);
    });

    it('ninguna respuesta del tablero trae costos ni utilidad', async () => {
      const text = JSON.stringify([(await admin.get('/api/dashboard/overview')).body, (await director.get('/api/dashboard/sellers')).body, (await director.get('/api/dashboard/installers')).body]);
      expect(text).not.toMatch(/materials|labor|profit|utilidad|costsRecorded/i);
    });
  });

  describe('Panel de ventas personal', () => {
    it('cada quien ve solo lo suyo; el instalador no entra', async () => {
      const mine = (await seller.get('/api/dashboard/seller').expect(200)).body;
      expect(mine.orderCount).toBe(2);
      expect(mine.month).toMatchObject({ sales: 20000, goal: 50000, percent: 40, missing: 30000, soldCount: 1 });
      expect((await other.get('/api/dashboard/seller')).body.month.sales).toBe(0);
      await installer.get('/api/dashboard/seller').expect(401);
      await request401(app);
    });

    it('Administración también vende: su panel y su tablero son suyos', async () => {
      const own = (await post(admin, '/api/orders', { client: { businessName: 'Venta directa' }, requiredService: 'Portón', sellerId: adminId })).body;
      await patch(admin, `/api/orders/${own.id}`, { quotedAmount: 8000 });
      await post(admin, `/api/orders/${own.id}/stage`, { status: 'APPROVED' });
      const panel = (await admin.get('/api/dashboard/seller').expect(200)).body;
      expect(panel.orderCount).toBe(1);
      expect(panel.month.sales).toBe(8000);
      expect((await seller.get('/api/dashboard/seller')).body.month.sales).toBe(20000); // no se mezcla
    });

    it('comisión pendiente: monto pactado manda; si no, 4 % propio / 3 % empresa', async () => {
      const id = (global as any).o1 as string;
      await patch(admin, `/api/orders/${id}`, { downPayment: 0 });
      await app.get(DataSource).query(`INSERT INTO order_costs ("orderId", materials, labor, commission) VALUES ($1, 1, 1, 1)`, [id]);
      await post(admin, `/api/orders/${id}/stage`, { status: 'PAID' }).expect(201);
      let m = (await seller.get('/api/dashboard/seller')).body.month;
      expect(m.pendingCommission).toBe(800); // 4 % de 20,000
      await patch(admin, `/api/orders/${id}`, { prospectOrigin: 'COMPANY' });
      m = (await seller.get('/api/dashboard/seller')).body.month;
      expect(m.pendingCommission).toBe(600); // 3 %
      await patch(admin, `/api/orders/${id}`, { sellerCommission: 777.77 });
      m = (await seller.get('/api/dashboard/seller')).body.month;
      expect(m.pendingCommission).toBe(777.77); // pactada
      expect(m.pendingCommissionCount).toBe(1);
      await patch(admin, `/api/orders/${id}`, { commissionPaid: true });
      expect((await seller.get('/api/dashboard/seller')).body.month.pendingCommission).toBe(0);
    });
  });

  describe('meta mensual', () => {
    it('Dirección la cambia; Administración, vendedor e instalador no; lo guardado se refleja', async () => {
      expect((await seller.get('/api/dashboard/goal').expect(200)).body.monthlySalesGoal).toBe(50000);
      await put(admin, '/api/dashboard/goal', { monthlySalesGoal: 1 }).expect(401);
      await put(seller, '/api/dashboard/goal', { monthlySalesGoal: 1 }).expect(401);
      await put(installer, '/api/dashboard/goal', { monthlySalesGoal: 1 }).expect(401);
      await put(director, '/api/dashboard/goal', { monthlySalesGoal: 100000 }).expect(200);
      await put(root, '/api/dashboard/goal', { monthlySalesGoal: 100000 }).expect(200);
      const m = (await seller.get('/api/dashboard/seller')).body.month;
      expect(m.goal).toBe(100000);
      expect(m.percent).toBe(20);
    });

    it('rechaza montos negativos o con más de 2 decimales (400)', async () => {
      await put(director, '/api/dashboard/goal', { monthlySalesGoal: -5 }).expect(400);
      await put(director, '/api/dashboard/goal', { monthlySalesGoal: 10.123 }).expect(400);
    });
  });

  describe('Panel de Vendedores y Rendimiento técnico (Dirección)', () => {
    it('Administración, vendedor e instalador reciben 401; Dirección y Superadmin entran', async () => {
      for (const url of ['/api/dashboard/sellers', '/api/dashboard/installers']) {
        await admin.get(url).expect(401);
        await seller.get(url).expect(401);
        await installer.get(url).expect(401);
        await director.get(url).expect(200);
        await root.get(url).expect(200);
      }
    });

    it('una tarjeta por vendedor y por quien tenga órdenes propias (Administración también vende)', async () => {
      const { body } = await director.get('/api/dashboard/sellers').expect(200);
      const names = body.items.map((s: any) => s.role);
      expect(names).toContain('SELLER');
      expect(names).toContain('ADMIN'); // la admin tiene una orden propia
      const marcia = body.items.find((s: any) => s.id === sellerId);
      // (la orden pagada quedó como prospecto de la empresa en la prueba de comisiones)
      expect(marcia).toMatchObject({ sales: 20000, ownProspects: 1, companyProspects: 1, activeOrders: 1 });
      expect(body.items.filter((s: any) => s.id === sellerId)).toHaveLength(1); // aparece una sola vez
    });

    it('rendimiento técnico: duración llegada → evidencia, promedio y sin repetir al instalador', async () => {
      const id = (global as any).o1 as string;
      const now = Date.now();
      await patch(admin, `/api/orders/${id}`, { arrivedAt: new Date(now - 2 * 3_600_000).toISOString() });
      await app.get(DataSource).getRepository(InstallationEvidenceEntity).save({ order: { id }, installer: { id: installerId }, completedAt: new Date(now) } as any);
      const { body } = await director.get('/api/dashboard/installers').expect(200);
      const row = body.items.find((i: any) => i.id === installerId);
      expect(row.finishedThisMonth).toBe(1);
      expect(Math.round(row.averageDurationMs / 3_600_000)).toBe(2);
      expect(row.history).toHaveLength(1);
      expect(row.history[0].clientName).toBe('Bodegas del Norte');
      expect(row.history[0].durationMs).toBeGreaterThan(0);
    });

    it('un usuario eliminado con órdenes sigue apareciendo hasta que no tenga nada', async () => {
      await root.delete(`/api/users/${await me(other)}`).set(CSRF).expect(200);
      const { body } = await director.get('/api/dashboard/sellers').expect(200);
      const luis = body.items.find((s: any) => s.fullName.includes('Usuario SELLER') && s.activeOrders === 1 && !s.active);
      expect(luis).toBeDefined();
    });
  });

  // Sin sesión
  it('sin cookie → 401 en todo', async () => {
    await request401(app);
  });
});

const request401 = async (app: NestExpressApplication) => {
  const request = (await import('supertest')).default;
  for (const url of ['overview', 'seller', 'goal', 'sellers', 'installers']) await request(app.getHttpServer()).get(`/api/dashboard/${url}`).expect(401);
};
