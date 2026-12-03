/** Costos por orden y dashboard financiero global contra PostgreSQL real. */
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { Agent, CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, withChannel } from './helpers';

describe('Finanzas y costos (e2e)', () => {
  let app: NestExpressApplication;
  let root: Agent, director: Agent, admin: Agent, seller: Agent, installer: Agent;
  const q = (sql: string, params: unknown[] = []) => app.get(DataSource).query(sql, params);
  const post = (a: Agent, url: string, body: Record<string, unknown> = {}) => a.post(url).set(CSRF).send(withChannel(url, body));
  const put = (a: Agent, url: string, body: object) => a.put(url).set(CSRF).send(body);
  const patch = (a: Agent, url: string, body: object) => a.patch(url).set(CSRF).send(body);

  /** Orden vendida (aprobada) con monto; `maintenance` la vuelve mantenimiento. */
  const sold = async (name: string, amount: number, body: object = {}) => {
    const id = (await post(seller, '/api/orders', { client: { businessName: name }, requiredService: name, ...body })).body.id as string;
    await patch(admin, `/api/orders/${id}`, { quotedAmount: amount });
    await post(admin, `/api/orders/${id}/stage`, { status: 'APPROVED' }).expect(201);
    return id;
  };

  let a: string, b: string, c: string, m: string;
  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
    root = await loginAs(app, SUPERADMIN);
    director = await createStaff(app, root, 'dir@adoors.test', 'DIRECTOR');
    admin = await createStaff(app, root, 'admin@adoors.test', 'ADMIN');
    seller = await createStaff(app, root, 'v1@adoors.test', 'SELLER');
    installer = await createStaff(app, root, 'inst@adoors.test', 'INSTALLER');
    a = await sold('A con costos', 10000);
    b = await sold('B con costos', 5000);
    c = await sold('C sin costos', 3000);
    m = await sold('M mantenimiento', 2000, { serviceType: 'MAINTENANCE' });
  });
  afterAll(async () => app.close());

  describe('costos por orden', () => {
    it('vendedor, instalador y sin sesión → 401', async () => {
      await seller.get(`/api/orders/${a}/costs`).expect(401);
      await put(seller, `/api/orders/${a}/costs`, { materials: 1, labor: 1, commission: 1 }).expect(401);
      await installer.get(`/api/orders/${a}/costs`).expect(401);
      await request(app.getHttpServer()).get(`/api/orders/${a}/costs`).expect(401);
    });

    it('sin costos: todo en 0, sin utilidad (no se infla con monto − 0)', async () => {
      const r = await admin.get(`/api/orders/${a}/costs`).expect(200);
      expect(r.body).toMatchObject({ recorded: false, materials: 0, labor: 0, commission: 0, price: 10000, profit: null, margin: null });
    });

    it('captura crea la fila; la utilidad y el margen los calcula el servidor', async () => {
      const r = await put(admin, `/api/orders/${a}/costs`, { materials: 4000, labor: 1500.5, commission: 500 }).expect(200);
      expect(r.body).toMatchObject({ recorded: true, cost: 6000.5, profit: 3999.5, recordedByName: 'Usuario ADMIN' });
      expect(r.body.margin).toBeCloseTo(39.995, 3);
      expect((await admin.get(`/api/orders/${a}`)).body.costsRecorded).toBe(true);
      expect(await q('SELECT count(*)::int n FROM order_costs WHERE "orderId" = $1', [a])).toEqual([{ n: 1 }]);
    });

    it('volver a guardar actualiza la misma fila y deja antes/después en el historial', async () => {
      await put(director, `/api/orders/${a}/costs`, { materials: 4000, labor: 2000, commission: 500 }).expect(200);
      expect(await q('SELECT count(*)::int n FROM order_costs WHERE "orderId" = $1', [a])).toEqual([{ n: 1 }]);
      const h = (await admin.get(`/api/orders/${a}/history`)).body;
      const upd = h.find((x: any) => x.action === 'COSTS_UPDATED');
      expect(h.map((x: any) => x.action)).toContain('COSTS_RECORDED');
      expect(upd.detail.before.labor).toBe(1500.5);
      expect(upd.detail.after.labor).toBe(2000);
    });

    it('costos inválidos → 400 "Captura costos válidos"; orden inexistente → 404', async () => {
      const url = `/api/orders/${b}/costs`;
      for (const body of [
        { materials: -1, labor: 0, commission: 0 },
        { materials: 'abc', labor: 0, commission: 0 },
        { materials: null, labor: 0, commission: 0 },
        { materials: 1.234, labor: 0, commission: 0 },
        { materials: 1e15, labor: 0, commission: 0 },
        { materials: 1, labor: 1 },
      ]) {
        const r = await put(admin, url, body).expect(400);
        expect(JSON.stringify(r.body.message)).toContain('Captura costos válidos');
      }
      await put(admin, '/api/orders/00000000-0000-4000-8000-000000000000/costs', { materials: 1, labor: 1, commission: 1 }).expect(404);
      expect(await q('SELECT count(*)::int n FROM order_costs WHERE "orderId" = $1', [b])).toEqual([{ n: 0 }]);
    });

    it('ninguna vista de orden del vendedor o instalador trae costos ni utilidad', async () => {
      await put(admin, `/api/orders/${b}/costs`, { materials: 2000, labor: 500, commission: 100 }).expect(200);
      for (const who of [seller, installer]) {
        const body = JSON.stringify((await who.get('/api/orders').expect(200)).body);
        expect(body).not.toMatch(/materials|labor|profit|margin|"cost"/i);
      }
      const one = JSON.stringify((await seller.get(`/api/orders/${a}`).expect(200)).body);
      expect(one).not.toMatch(/materials|labor|profit|margin|"cost"|costsRecorded/i);
      expect(JSON.stringify((await seller.get('/api/dashboard/seller').expect(200)).body)).not.toMatch(/materials|labor|profit|margin|"cost"/i);
    });
  });

  describe('dashboard financiero global', () => {
    it('Administración, vendedor, instalador y sin sesión → 401; Dirección y Superadmin entran', async () => {
      await admin.get('/api/finance/director').expect(401);
      await seller.get('/api/finance/director').expect(401);
      await installer.get('/api/finance/director').expect(401);
      await request(app.getHttpServer()).get('/api/finance/director').expect(401);
      await director.get('/api/finance/director').expect(200);
      await root.get('/api/finance/director').expect(200);
    });

    it('la utilidad solo cuenta ventas con costos; las demás se listan aparte con su monto', async () => {
      const r = (await director.get('/api/finance/director').expect(200)).body;
      // A: 10000 − 6500 = 3500 · B: 5000 − 2600 = 2400
      expect(r.summary).toMatchObject({ sold: 20000, price: 15000, cost: 9100, profit: 5900, withoutCosts: 2, soldWithoutCosts: 5000 });
      expect(r.summary.margin).toBeCloseTo((5900 / 15000) * 100, 5);
      expect(r.withoutCosts.map((x: any) => x.clientName).sort()).toEqual(['C sin costos', 'M mantenimiento']);
      expect(r.withoutCosts.find((x: any) => x.clientName === 'C sin costos')).toMatchObject({ amount: 3000, sellerName: 'Usuario SELLER' });
      expect(r.byService.maintenance).toMatchObject({ sold: 2000, withoutCosts: 1 });
      expect(r.byService.sales.sold).toBe(18000);
    });

    it('agregar los costos faltantes saca la venta de la lista y suma a la utilidad', async () => {
      await put(admin, `/api/orders/${c}/costs`, { materials: 1000, labor: 500, commission: 0 }).expect(200);
      const r = (await director.get('/api/finance/director').expect(200)).body;
      expect(r.summary).toMatchObject({ profit: 7400, withoutCosts: 1, soldWithoutCosts: 2000 });
      expect(r.withoutCosts.map((x: any) => x.clientName)).toEqual(['M mantenimiento']);
    });

    it('serie diaria con la misma utilidad que el resumen', async () => {
      const r = (await director.get('/api/finance/director').expect(200)).body;
      expect(r.series.reduce((t: number, d: any) => t + d.profit, 0)).toBeCloseTo(r.summary.profit, 2);
    });

    it('periodo sin ventas: todo en 0, margen 0 y sin dividir entre cero', async () => {
      const r = (await director.get('/api/finance/director?from=2020-01-01&to=2020-01-31').expect(200)).body;
      expect(r.summary).toMatchObject({ sold: 0, price: 0, cost: 0, profit: 0, margin: 0, withoutCosts: 0 });
      expect(r.series).toEqual([]);
      expect(r.withoutCosts).toEqual([]);
    });

    it('la utilidad neta del mes no depende del selector de periodo', async () => {
      await post(admin, `/api/orders/${a}/stage`, { status: 'ON_ROUTE' }).expect(201);
      await post(admin, `/api/orders/${a}/stage`, { status: 'INSTALLED' }).expect(201);
      const inMonth = (await director.get('/api/finance/director').expect(200)).body.netProfitMonth;
      const other = (await director.get('/api/finance/director?from=2020-01-01&to=2020-01-31').expect(200)).body.netProfitMonth;
      expect(inMonth).toMatchObject({ sold: 10000, profit: 3500 });
      expect(other).toEqual(inMonth);
    });

    it('el aviso de costos pendientes incluye las cerradas este mes sin costos aunque se vendieran fuera del periodo', async () => {
      const id = await sold('Cerrada sin costos', 4321);
      await q(`DELETE FROM order_costs WHERE "orderId" = $1`, [id]);
      // vendida hace 3 meses, instalada hoy: no está en el periodo de hace 3 meses... pero sí es "trabajo terminado" de este mes
      await q(`UPDATE orders SET status = 'INSTALLED', "approvedAt" = now() - interval '90 days', "completedAt" = now() WHERE id = $1`, [id]);
      const old = (await director.get('/api/finance/director?from=2020-01-01&to=2020-01-31').expect(200)).body;
      expect(old.summary.sold).toBe(0); // fuera del periodo elegido
      expect(old.withoutCosts.map((r: any) => r.id)).toContain(id);
      expect(old.withoutCostsTotal).toBe(old.withoutCosts.reduce((t: number, r: any) => Math.round((t + Number(r.amount ?? 0)) * 100) / 100, 0));
      expect(old.withoutCostsTotal).toBeGreaterThanOrEqual(4321);
      const now = (await director.get('/api/finance/director').expect(200)).body;
      expect(now.withoutCosts.filter((r: any) => r.id === id)).toHaveLength(1); // sin repetir
      await q(`DELETE FROM orders WHERE id = $1`, [id]);
    });

    it('fechas mal formadas → 400', async () => {
      await director.get('/api/finance/director?from=ayer').expect(400);
      await director.get('/api/finance/director?from=2026-12-31&to=2026-12-01').expect(400);
    });
  });
});
