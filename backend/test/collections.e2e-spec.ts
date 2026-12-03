/**
 * Cobranza y comisiones contra PostgreSQL real: qué etapas entran, saldo calculado por el servidor, alcance por rol
 * (vendedor solo lo suyo, 404 con lo ajeno), comisión pagada solo con la orden pagada y que no haya costos en las respuestas.
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { Agent, CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, withChannel } from './helpers';

describe('Cobranza y comisiones (e2e)', () => {
  let app: NestExpressApplication;
  let root: Agent, admin: Agent, seller1: Agent, seller2: Agent, installer: Agent;
  let seller1Id: string, seller2Id: string;
  const ids: Record<string, string> = {};

  const post = (a: Agent, url: string, body: Record<string, unknown> = {}) => a.post(url).set(CSRF).send(withChannel(url, body));
  const patch = (a: Agent, url: string, body: object) => a.patch(url).set(CSRF).send(body);
  const me = async (a: Agent) => (await a.get('/api/auth/me')).body.user.id as string;
  const stage = (id: string, status: string) => post(root, `/api/orders/${id}/stage`, { status });
  const addCosts = (orderId: string) => app.get(DataSource).query(`INSERT INTO order_costs ("orderId", materials, labor, commission) VALUES ($1, 100, 100, 100)`, [orderId]);

  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
    root = await loginAs(app, SUPERADMIN);
    admin = await createStaff(app, root, 'admin@adoors.test', 'ADMIN');
    seller1 = await createStaff(app, root, 'v1@adoors.test', 'SELLER');
    seller2 = await createStaff(app, root, 'v2@adoors.test', 'SELLER');
    installer = await createStaff(app, root, 'inst@adoors.test', 'INSTALLER');
    [seller1Id, seller2Id] = [await me(seller1), await me(seller2)];

    const make = async (agent: Agent, name: string, body: object = {}) => (await post(agent, '/api/orders', { client: { businessName: name, phone: '6141112233' }, requiredService: name, ...body })).body.id as string;
    ids.A = await make(seller1, 'A en ruta');
    ids.B = await make(seller1, 'B pagada');
    ids.C = await make(seller2, 'C instalada');
    ids.D = await make(seller1, 'D nuevo contacto');
    ids.W = await make(seller2, 'W garantía');
    await patch(admin, `/api/orders/${ids.A}`, { quotedAmount: 10000, downPayment: 2500 });
    await patch(admin, `/api/orders/${ids.B}`, { quotedAmount: 20000 });
    await patch(admin, `/api/orders/${ids.C}`, { quotedAmount: 5000.5 });
    await patch(admin, `/api/orders/${ids.W}`, { isWarranty: true, quotedAmount: 0 });
    for (const k of ['A', 'B', 'C', 'W']) await stage(ids[k]!, 'APPROVED');
    await stage(ids.A!, 'ON_ROUTE');
    await stage(ids.C!, 'INSTALLED');
    await addCosts(ids.B!);
    await stage(ids.B!, 'PAID');
  });
  afterAll(async () => app.close());

  describe('Cobranza', () => {
    it('solo Administración: vendedor, instalador y sin sesión → 401', async () => {
      await admin.get('/api/collections').expect(200);
      await seller1.get('/api/collections').expect(401);
      await installer.get('/api/collections').expect(401);
      await request(app.getHttpServer()).get('/api/collections').expect(401);
    });

    it('lista En ruta, Instalada y Pagada (no Nuevo contacto) con saldo calculado por el servidor', async () => {
      const { body } = await admin.get('/api/collections').expect(200);
      const byFolio = Object.fromEntries(body.items.map((r: any) => [r.client.businessName, r]));
      expect(Object.keys(byFolio).sort()).toEqual(['A en ruta', 'B pagada', 'C instalada']);
      expect(byFolio['A en ruta']).toMatchObject({ status: 'ON_ROUTE', quotedAmount: 10000, downPayment: 2500, balance: 7500 });
      expect(byFolio['B pagada'].balance).toBe(20000);
      expect(byFolio['C instalada'].balance).toBe(5000.5);
      // totales = suma de las mismas filas
      expect(body.totals).toEqual({ quoted: 35000.5, downPayment: 2500, balance: 32500.5 });
    });

    it('"Por cobrar" también entra (en Lovable se quedaba fuera)', async () => {
      await stage(ids.C!, 'TO_COLLECT').expect(201);
      const { body } = await admin.get('/api/collections').expect(200);
      expect(body.items.find((r: any) => r.client.businessName === 'C instalada').status).toBe('TO_COLLECT');
      expect((await admin.get('/api/collections?status=TO_COLLECT').expect(200)).body.items).toHaveLength(1);
    });

    it('costsRecorded por orden; sin costos ni utilidad en la respuesta', async () => {
      const { body } = await admin.get('/api/collections').expect(200);
      expect(body.items.find((r: any) => r.client.businessName === 'B pagada').costsRecorded).toBe(true);
      expect(body.items.find((r: any) => r.client.businessName === 'A en ruta').costsRecorded).toBe(false);
      expect(JSON.stringify(body)).not.toMatch(/materials|labor|profit|utilidad/i);
    });

    it('filtros: por etapa y búsqueda; etapa inválida → 400', async () => {
      expect((await admin.get('/api/collections?status=PAID').expect(200)).body.items).toHaveLength(1);
      expect((await admin.get('/api/collections?q=pagada').expect(200)).body.items).toHaveLength(1);
      expect((await admin.get('/api/collections?q=zzz').expect(200)).body.items).toHaveLength(0);
      await admin.get('/api/collections?status=NEW_CONTACT').expect(400);
    });

    it('una orden pagada sin costos o con monto $0 sigue bloqueada (409) desde Cobranza', async () => {
      const res = await stage(ids.A!, 'PAID').expect(409);
      expect(res.body.message).toMatch(/costos/);
      const g = await stage(ids.W!, 'PAID').expect(201); // la garantía se finaliza sin monto ni costos
      expect(g.body.status).toBe('PAID');
    });
  });

  describe('Comisiones', () => {
    it('el vendedor ve solo las suyas; 4 % sobre el monto cotizado; saldo incluido', async () => {
      const { body } = await seller1.get('/api/commissions').expect(200);
      const names = body.items.map((r: any) => r.client.businessName).sort();
      expect(names).toEqual(['A en ruta', 'B pagada']);
      const b = body.items.find((r: any) => r.client.businessName === 'B pagada');
      expect(b).toMatchObject({ commission: 800, state: 'PENDING', commissionPaid: false });
      const a = body.items.find((r: any) => r.client.businessName === 'A en ruta');
      expect(a).toMatchObject({ commission: 400, state: 'IN_PROGRESS', balance: 7500 });
      expect(body.totals).toEqual({ pending: 800, paid: 0, inProgress: 400 });
      expect(JSON.stringify(body)).not.toMatch(/materials|labor|profit|costsRecorded/i);
    });

    it('sellerId ajeno → 404; el propio sirve; instalador y sin sesión → 401', async () => {
      await seller1.get(`/api/commissions?sellerId=${seller2Id}`).expect(404);
      await seller1.get(`/api/commissions?sellerId=${seller1Id}`).expect(200);
      await installer.get('/api/commissions').expect(401);
      await request(app.getHttpServer()).get('/api/commissions').expect(401);
    });

    it('Administración ve las de todos y filtra por vendedor y estado', async () => {
      const all = (await admin.get('/api/commissions').expect(200)).body;
      expect(all.items.length).toBe(4); // A, B, C y la garantía (la nueva venta de seller2)
      const s2 = (await admin.get(`/api/commissions?sellerId=${seller2Id}`).expect(200)).body;
      expect(s2.items.every((r: any) => r.seller.id === seller2Id)).toBe(true);
      const pending = (await admin.get('/api/commissions?state=PENDING').expect(200)).body;
      expect(pending.items.every((r: any) => r.state === 'PENDING')).toBe(true);
      await admin.get('/api/commissions?state=raro').expect(400);
    });

    it('una garantía no genera comisión', async () => {
      const { body } = await seller2.get('/api/commissions').expect(200);
      const w = body.items.find((r: any) => r.client.businessName === 'W garantía');
      expect(w.commission).toBe(0);
      expect(w.state).toBe('NONE'); // nunca queda "pendiente" de pagar
    });

    it('solo Administración marca la comisión como pagada, y solo con la orden pagada', async () => {
      const forbidden = await patch(seller1, `/api/orders/${ids.B}`, { commissionPaid: true }).expect(403);
      expect(forbidden.body.message).toMatch(/commissionPaid/);
      const early = await patch(admin, `/api/orders/${ids.A}`, { commissionPaid: true }).expect(409);
      expect(early.body.message).toMatch(/cuando la orden está pagada/);

      await patch(admin, `/api/orders/${ids.B}`, { commissionPaid: true }).expect(200);
      const { body } = await seller1.get('/api/commissions').expect(200);
      expect(body.items.find((r: any) => r.client.businessName === 'B pagada').state).toBe('PAID');
      expect(body.totals).toEqual({ pending: 0, paid: 800, inProgress: 400 });
    });

    it('el historial deja quién marcó la comisión y quién registró el anticipo', async () => {
      const history = (await admin.get(`/api/orders/${ids.B}/history`).expect(200)).body;
      const paid = history.find((h: any) => h.action === 'ORDER_UPDATED' && h.detail?.changes?.commissionPaid);
      expect(paid.userName).toBeTruthy();
      const a = (await admin.get(`/api/orders/${ids.A}/history`).expect(200)).body;
      expect(a.some((h: any) => h.detail?.changes?.downPayment)).toBe(true);
    });
  });
});
