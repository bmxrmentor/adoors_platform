/**
 * Clientes y órdenes contra PostgreSQL real: alcance por rol (404), campos prohibidos (403),
 * matriz de etapas, candado de "Pagada" (409), fechas automáticas y que ninguna vista traiga costos.
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { OrderCostEntity } from '../src/orders/entities/order_cost.entity';
import { MSG_COSTS_MISSING, MSG_ZERO_AMOUNT } from '../src/orders/utils/order-lifecycle';
import { Agent, CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, withChannel } from './helpers';
import request from 'supertest';

describe('Clientes y órdenes (e2e)', () => {
  let app: NestExpressApplication;
  let director: Agent, admin: Agent, seller1: Agent, seller2: Agent, installer: Agent;
  let installerId: string;
  let orderId: string, clientId: string;

  const post = (a: Agent, url: string, body: Record<string, unknown> = {}) => a.post(url).set(CSRF).send(withChannel(url, body));
  const patch = (a: Agent, url: string, body: object) => a.patch(url).set(CSRF).send(body);
  const stage = (a: Agent, id: string, body: Record<string, unknown>) => post(a, `/api/orders/${id}/stage`, body);

  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
    director = await loginAs(app, SUPERADMIN);
    admin = await createStaff(app, director, 'admin@adoors.test', 'ADMIN');
    seller1 = await createStaff(app, director, 'v1@adoors.test', 'SELLER');
    seller2 = await createStaff(app, director, 'v2@adoors.test', 'SELLER');
    installer = await createStaff(app, director, 'inst@adoors.test', 'INSTALLER');
    installerId = (await installer.get('/api/auth/me')).body.user.id;
  });
  afterAll(async () => app.close());

  describe('sin sesión o rol incorrecto', () => {
    it('sin cookie → 401', async () => {
      await request(app.getHttpServer()).get('/api/orders').expect(401);
      await request(app.getHttpServer()).get('/api/clients').expect(401);
    });
    it('el instalador no entra a clientes ni crea órdenes → 401', async () => {
      await installer.get('/api/clients').expect(401);
      await post(installer, '/api/orders', { client: { businessName: 'X Y' }, requiredService: 'algo' }).expect(401);
    });
    it('POST sin X-Requested-With → 403', async () => {
      await seller1.post('/api/orders').send({}).expect(403);
    });
  });

  describe('alta y alcance', () => {
    it('el vendedor crea un prospecto (cliente nuevo + orden) y queda como suyo', async () => {
      const res = await post(seller1, '/api/orders', {
        client: { businessName: 'Bodegas del Norte', phone: '6141112233', address: 'Av. Industrial 123' },
        requiredService: 'Puerta seccional 4x3 m',
      }).expect(201);
      orderId = res.body.id;
      clientId = res.body.client.id;
      expect(res.body.status).toBe('NEW_CONTACT');
      expect(res.body).not.toHaveProperty('prospectOrigin'); // el origen es de Administración
      expect(res.body.folio).toMatch(/^ORD-\d{6}-[0-9a-f]{4}$/);
      expect(res.body.seller.fullName).toBe('Usuario SELLER');
      expect(res.body.stageChangedAt).toBeTruthy();
    });

    it('otro vendedor no ve la orden ni el cliente (404, no 403)', async () => {
      await seller2.get(`/api/orders/${orderId}`).expect(404);
      await seller2.get(`/api/clients/${clientId}`).expect(404);
      await patch(seller2, `/api/orders/${orderId}`, { notes: 'x' }).expect(404);
      await stage(seller2, orderId, { status: 'WAITING_QUOTE' }).expect(404);
      expect((await seller2.get('/api/orders')).body.total).toBe(0);
      expect((await seller2.get('/api/clients')).body.total).toBe(0);
    });

    it('un vendedor no puede crear una orden sobre un cliente ajeno (404)', async () => {
      await post(seller2, '/api/orders', { clientId, requiredService: 'otra cosa' }).expect(404);
    });

    it('el vendedor no puede fijar campos de Administración al crear (403 con el campo)', async () => {
      const res = await post(seller1, '/api/orders', { client: { businessName: 'Otro Cliente' }, requiredService: 'algo', quotedAmount: 5 }).expect(403);
      expect(res.body.message).toMatch(/quotedAmount/);
    });

    it('la lista del vendedor y la de Administración', async () => {
      expect((await seller1.get('/api/orders')).body.total).toBe(1);
      expect((await admin.get('/api/orders')).body.total).toBe(1);
      expect((await admin.get('/api/orders?q=bodegas')).body.total).toBe(1);
      expect((await admin.get('/api/orders?q=zzzz')).body.total).toBe(0);
      expect((await seller1.get('/api/orders/board')).body.items).toHaveLength(1);
    });
  });

  describe('permisos por campo', () => {
    it('el vendedor edita descripción y notas, pero no el monto (403 con el nombre del campo)', async () => {
      await patch(seller1, `/api/orders/${orderId}`, { notes: 'Pidió visita el lunes' }).expect(200);
      const res = await patch(seller1, `/api/orders/${orderId}`, { quotedAmount: 1 }).expect(403);
      expect(res.body.message).toMatch(/quotedAmount/);
      for (const field of ['installerId', 'downPayment', 'sellerCommission', 'isWarranty', 'prospectOrigin']) {
        await patch(seller1, `/api/orders/${orderId}`, { [field]: field === 'isWarranty' ? true : null }).expect(403);
      }
    });

    it('ningún cliente puede mandar fechas de etapa ni el folio (400)', async () => {
      for (const field of ['approvedAt', 'paidAt', 'completedAt', 'stageChangedAt', 'folio', 'status']) {
        await patch(admin, `/api/orders/${orderId}`, { [field]: '2020-01-01T00:00:00Z' }).expect(400);
      }
    });

    it('Administración asigna monto e instalador y la vista de instalador no trae montos', async () => {
      await patch(admin, `/api/orders/${orderId}`, { quotedAmount: 12500.5, installerId, sellerCommission: 500 }).expect(200);
      await installer.get(`/api/orders/${orderId}`).expect(200);
      const view = (await installer.get(`/api/orders/${orderId}`)).body;
      for (const key of ['quotedAmount', 'downPayment', 'sellerCommission', 'balance', 'seller', 'notes', 'costsRecorded']) {
        expect(view).not.toHaveProperty(key);
      }
      expect(view.client.address).toBe('Av. Industrial 123');
      const mine = (await installer.get('/api/orders')).body;
      expect(mine.total).toBe(1);
    });

    it('el instalador no cambia montos ni etapas fuera de su alcance', async () => {
      await patch(installer, `/api/orders/${orderId}`, { quotedAmount: 1 }).expect(403);
      await patch(installer, `/api/orders/${orderId}`, { notes: 'x' }).expect(403);
      await stage(installer, orderId, { status: 'ON_ROUTE' }).expect(403); // todavía no está Aprobada
      await stage(installer, orderId, { status: 'PAID' }).expect(403);
    });

    it('anticipo mayor al monto cotizado → 400; el saldo lo calcula el servidor', async () => {
      await patch(admin, `/api/orders/${orderId}`, { downPayment: 99999 }).expect(400);
      const res = await patch(admin, `/api/orders/${orderId}`, { downPayment: 5000.25 }).expect(200);
      expect(res.body.balance).toBe(7500.25);
    });

    it('montos con más de 2 decimales o negativos → 400', async () => {
      await patch(admin, `/api/orders/${orderId}`, { quotedAmount: 10.123 }).expect(400);
      await patch(admin, `/api/orders/${orderId}`, { quotedAmount: -5 }).expect(400);
    });

    it('el vendedor no ve costos ni utilidad en ninguna respuesta', async () => {
      const text = JSON.stringify([(await seller1.get(`/api/orders/${orderId}`)).body, (await seller1.get('/api/orders')).body, (await seller1.get('/api/orders/board')).body]);
      expect(text).not.toMatch(/materials|labor|profit|utilidad|costsRecorded|"commission"/i);
    });
  });

  describe('etapas', () => {
    it('el vendedor avanza hasta Cotización enviada pero no a Aprobada', async () => {
      await stage(seller1, orderId, { status: 'WAITING_QUOTE' }).expect(201);
      await stage(seller1, orderId, { status: 'QUOTE_SENT' }).expect(201);
      await stage(seller1, orderId, { status: 'APPROVED' }).expect(403);
      await stage(seller1, orderId, { status: 'QUOTE_SENT' }).expect(400); // ya está ahí
    });

    it('rechazar exige motivo y nota; se puede recuperar', async () => {
      await stage(seller1, orderId, { status: 'REJECTED' }).expect(400);
      await stage(seller1, orderId, { status: 'REJECTED', rejectionReason: 'PRICE' }).expect(400);
      const res = await stage(seller1, orderId, { status: 'REJECTED', rejectionReason: 'PRICE', rejectionNote: 'Lo encontró más barato' }).expect(201);
      expect(res.body).toMatchObject({ status: 'REJECTED', rejectionReason: 'PRICE' });
      const back = await stage(seller1, orderId, { status: 'WAITING_QUOTE' }).expect(201);
      expect(back.body.rejectionReason).toBeNull();
    });

    it('Administración aprueba: approvedAt se fija en el servidor una sola vez', async () => {
      const first = (await stage(admin, orderId, { status: 'APPROVED' }).expect(201)).body;
      expect(first.approvedAt).toBeTruthy();
      await stage(admin, orderId, { status: 'WAITING_QUOTE' }).expect(201);
      const again = (await stage(admin, orderId, { status: 'APPROVED' }).expect(201)).body;
      expect(again.approvedAt).toBe(first.approvedAt);
    });

    it('el instalador marca En ruta e Instalada; completedAt se fija', async () => {
      await stage(installer, orderId, { status: 'ON_ROUTE' }).expect(201);
      await patch(installer, `/api/orders/${orderId}`, { arrivedAt: new Date().toISOString() }).expect(200);
      // Sin evidencia de cierre no puede terminar (la ruta normal es POST /orders/:id/evidence)
      await stage(installer, orderId, { status: 'INSTALLED' }).expect(409);
      await app.get(DataSource).query(`INSERT INTO installation_evidence ("orderId", "completedAt") VALUES ($1, now())`, [orderId]);
      const res = await stage(installer, orderId, { status: 'INSTALLED' }).expect(201);
      expect(res.body.status).toBe('INSTALLED');
      expect(res.body).not.toHaveProperty('completedAt'); // el instalador no ve fechas de gestión
      expect((await admin.get(`/api/orders/${orderId}`)).body.completedAt).toBeTruthy();
      await stage(installer, orderId, { status: 'TO_COLLECT' }).expect(403);
    });

    it('Pagada sin costos → 409; con monto $0 → 409; con costos y monto → 201', async () => {
      const res = await stage(admin, orderId, { status: 'PAID' }).expect(409);
      expect(res.body.message).toBe(MSG_COSTS_MISSING);

      await patch(admin, `/api/orders/${orderId}`, { quotedAmount: 0, downPayment: 0 }).expect(200);
      const zero = await stage(admin, orderId, { status: 'PAID' }).expect(409);
      expect([MSG_ZERO_AMOUNT, MSG_COSTS_MISSING]).toContain(zero.body.message);
      expect(zero.body.message).toBe(MSG_ZERO_AMOUNT);

      await patch(admin, `/api/orders/${orderId}`, { quotedAmount: 12500.5 }).expect(200);
      await app.get(DataSource).getRepository(OrderCostEntity).save({ order: { id: orderId }, materials: 4000, labor: 1500, commission: 500 } as any);
      expect((await admin.get(`/api/orders/${orderId}`)).body.costsRecorded).toBe(true);
      const paid = await stage(admin, orderId, { status: 'PAID' }).expect(201);
      expect(paid.body.paidAt).toBeTruthy();
    });

    it('una garantía se finaliza sin monto ni costos', async () => {
      const o = (await post(admin, '/api/orders', { client: { businessName: 'Garantía SA' }, requiredService: 'Reparación sin cobro' }).expect(201)).body;
      await patch(admin, `/api/orders/${o.id}`, { isWarranty: true }).expect(200);
      await stage(admin, o.id, { status: 'PAID' }).expect(201);
    });
  });

  describe('administración también vende (panel de ventas personal)', () => {
    it('un admin crea un prospecto propio y lo ve en su tablero; el vendedor no lo ve', async () => {
      const adminId = (await admin.get('/api/auth/me')).body.user.id;
      const res = await post(admin, '/api/orders', { client: { businessName: 'Cliente del Admin' }, requiredService: 'Venta directa', sellerId: adminId }).expect(201);
      expect(res.body.seller.id).toBe(adminId);
      const mine = (await admin.get(`/api/orders/board?sellerId=${adminId}`)).body.items;
      expect(mine.map((o: any) => o.id)).toContain(res.body.id);
      await seller1.get(`/api/orders/${res.body.id}`).expect(404);
    });
  });

  describe('globos del menú (pending-count)', () => {
    const counts = async (a: Agent) => (await a.get('/api/orders/pending-count').expect(200)).body as { pipeline: number | null; mine: number };

    it('Administración cuenta lo que falta por cotizar; el vendedor, solo sus prospectos nuevos sin mantenimientos', async () => {
      const [adm, s1, s2] = [await counts(admin), await counts(seller1), await counts(seller2)];
      const mk = async (a: Agent, name: string, extra: object = {}) =>
        (await post(a, '/api/orders', { client: { businessName: name }, requiredService: name, ...extra }).expect(201)).body.id as string;
      const first = await mk(seller1, 'Globo 1');
      await mk(seller1, 'Mantenimiento de puerta', { serviceType: 'MAINTENANCE' });
      await mk(seller2, 'Globo 2');

      // Pipeline General: las 3 (incluye el mantenimiento); Pipeline personal: sin el mantenimiento y solo las suyas
      expect(await counts(admin)).toEqual({ pipeline: adm.pipeline! + 3, mine: adm.mine });
      expect(await counts(seller1)).toEqual({ pipeline: null, mine: s1.mine + 1 });
      expect(await counts(seller2)).toEqual({ pipeline: null, mine: s2.mine + 1 });

      // Esperando cotización sigue pendiente en el Pipeline General, pero ya no es un prospecto nuevo del vendedor
      await stage(admin, first, { status: 'WAITING_QUOTE' }).expect(201);
      expect(await counts(admin)).toEqual({ pipeline: adm.pipeline! + 3, mine: adm.mine });
      expect(await counts(seller1)).toEqual({ pipeline: null, mine: s1.mine });

      // Cotizada: sale del Pipeline General
      await patch(admin, `/api/orders/${first}`, { quotedAmount: 1000 }).expect(200);
      await stage(admin, first, { status: 'QUOTE_SENT' }).expect(201);
      expect((await counts(admin)).pipeline).toBe(adm.pipeline! + 2);
    });

    it('el director también lo ve; el instalador y sin sesión → 401', async () => {
      expect((await counts(director)).pipeline).not.toBeNull();
      await installer.get('/api/orders/pending-count').expect(401);
      await request(app.getHttpServer()).get('/api/orders/pending-count').expect(401);
    });
  });

  describe('alertas de la tarjeta (paridad con Lovable)', () => {
    const db = () => app.get(DataSource);
    it('Requiere seguimiento: cotización enviada hace 3+ días; la ven Administración y el vendedor dueño', async () => {
      const id = (await post(seller1, '/api/orders', { client: { businessName: 'Seguimiento' }, requiredService: 'Puerta' }).expect(201)).body.id;
      await patch(admin, `/api/orders/${id}`, { quotedAmount: 5000 }).expect(200);
      await stage(admin, id, { status: 'QUOTE_SENT' }).expect(201);
      expect((await admin.get(`/api/orders/${id}`)).body.followUpDays).toBeNull(); // recién enviada
      // El alta cuenta como contacto: se mueven atrás la etapa y el último contacto
      await db().query(`UPDATE orders SET "stageChangedAt" = now() - interval '4 days', "lastContactAt" = now() - interval '6 days' WHERE id = $1`, [id]);
      expect((await admin.get(`/api/orders/${id}`)).body.followUpDays).toBe(4);
      expect((await seller1.get(`/api/orders/${id}`)).body.followUpDays).toBe(4);
    });

    it('Confirmar Pago: instalada con saldo; solo Administración y Dirección lo reciben', async () => {
      const id = (await post(seller1, '/api/orders', { client: { businessName: 'Por cobrar' }, requiredService: 'Motor' }).expect(201)).body.id;
      await db().query(`UPDATE orders SET status = 'INSTALLED', "quotedAmount" = 9300, "downPayment" = 4000, "installerId" = $2 WHERE id = $1`, [id, installerId]);
      expect((await admin.get(`/api/orders/${id}`)).body.needsPaymentConfirmation).toBe(true);
      expect((await director.get(`/api/orders/${id}`)).body.needsPaymentConfirmation).toBe(true);
      expect((await seller1.get(`/api/orders/${id}`)).body).not.toHaveProperty('needsPaymentConfirmation');
      const inst = (await installer.get(`/api/orders/${id}`).expect(200)).body;
      expect(inst).not.toHaveProperty('needsPaymentConfirmation');
      expect(inst).not.toHaveProperty('followUpDays');
      await db().query(`UPDATE orders SET "downPayment" = 9300 WHERE id = $1`, [id]);
      expect((await admin.get(`/api/orders/${id}`)).body.needsPaymentConfirmation).toBe(false);
    });
  });

  describe('historial y alertas', () => {
    it('Administración ve el historial con quién hizo cada cambio; el vendedor no (401)', async () => {
      const res = await admin.get(`/api/orders/${orderId}/history`).expect(200);
      const actions = res.body.map((e: any) => e.action);
      expect(actions).toEqual(expect.arrayContaining(['ORDER_CREATED', 'ORDER_UPDATED', 'ORDER_STAGE_CHANGED']));
      expect(res.body[0].userName).toBeTruthy();
      await seller1.get(`/api/orders/${orderId}/history`).expect(401);
    });

    it('órdenes detenidas: solo Administración', async () => {
      await seller1.get('/api/orders/stalled').expect(401);
      const res = await admin.get('/api/orders/stalled').expect(200);
      expect(Array.isArray(res.body.items)).toBe(true);
    });
  });

  describe('personal', () => {
    it('desactivar al instalador deja sus órdenes sin instalador', async () => {
      const o = (await post(admin, '/api/orders', { client: { businessName: 'Cliente Asignado' }, requiredService: 'Instalación' }).expect(201)).body;
      await patch(admin, `/api/orders/${o.id}`, { installerId }).expect(200);
      await patch(director, `/api/users/${installerId}`, { status: 'DISABLED' }).expect(200);
      expect((await admin.get(`/api/orders/${o.id}`)).body.installer).toBeNull();
    });
  });

  describe('Reporte Semanal: canal y "Registré contacto"', () => {
    const db = () => app.get(DataSource);
    const raw = (a: Agent, body: Record<string, unknown>) => a.post('/api/orders').set(CSRF).send(body);
    let mine: string;

    it('el canal es obligatorio en prospectos de venta, no en mantenimientos; el alta cuenta como último contacto', async () => {
      const res = await raw(seller1, { client: { businessName: 'Sin canal SA' }, requiredService: 'Puerta' }).expect(400);
      expect(res.body.message).toMatch(/canal/);
      await raw(seller1, { client: { businessName: 'Canal raro' }, requiredService: 'Puerta', prospectChannel: 'TIKTOK' }).expect(400);
      await raw(seller1, { client: { businessName: 'Mantenimiento' }, requiredService: 'Ajuste', serviceType: 'MAINTENANCE' }).expect(201);
      const o = (await raw(seller1, { client: { businessName: 'Canal Anuncio' }, requiredService: 'Cortina', prospectChannel: 'AD' }).expect(201)).body;
      expect(o.prospectChannel).toBe('AD');
      expect(Math.abs(new Date(o.lastContactAt).getTime() - new Date(o.createdAt).getTime())).toBeLessThan(5000);
      mine = o.id;
    });

    it('el vendedor cambia el canal y registra contactos solo en lo suyo (ajeno 404, instalador 401)', async () => {
      expect((await patch(seller1, `/api/orders/${mine}`, { prospectChannel: 'REFERRAL' }).expect(200)).body.prospectChannel).toBe('REFERRAL');
      await patch(seller2, `/api/orders/${mine}`, { prospectChannel: 'OWN' }).expect(404);
      await post(seller2, `/api/orders/${mine}/contacts`, { medium: 'CALL' }).expect(404);
      await seller2.get(`/api/orders/${mine}/contacts`).expect(404);
      await post(installer, `/api/orders/${mine}/contacts`, {}).expect(401);
      await installer.get(`/api/orders/${mine}/contacts`).expect(401);
      await post(seller1, `/api/orders/${mine}/contacts`, { medium: 'FAX' }).expect(400);
    });

    it('"Registré contacto": el servidor fija la fecha y el último contacto, con historial; no acepta lastContactAt', async () => {
      await db().query(`UPDATE orders SET "lastContactAt" = now() - interval '10 days' WHERE id = $1`, [mine]);
      await patch(seller1, `/api/orders/${mine}`, { lastContactAt: '2020-01-01T00:00:00Z' }).expect(400);
      const before = Date.now();
      const o = (await post(seller1, `/api/orders/${mine}/contacts`, { medium: 'WHATSAPP', note: '  Lo platica con su socio  ' }).expect(201)).body;
      expect(new Date(o.lastContactAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
      await post(admin, `/api/orders/${mine}/contacts`, {}).expect(201); // por omisión, llamada
      const list = (await seller1.get(`/api/orders/${mine}/contacts`).expect(200)).body.items;
      expect(list.map((c) => [c.medium, c.note])).toEqual([['CALL', null], ['WHATSAPP', 'Lo platica con su socio']]);
      expect(list[1].userName).toBeTruthy();
      const history = (await admin.get(`/api/orders/${mine}/history`).expect(200)).body;
      expect(JSON.stringify(history)).toContain('PROSPECT_CONTACTED');
    });

    it('el reporte es de Administración y Dirección (vendedor e instalador 401) y valida la semana', async () => {
      await seller1.get('/api/dashboard/weekly').expect(401);
      await installer.get('/api/dashboard/weekly').expect(401);
      await admin.get('/api/dashboard/weekly?week=2026-02-31').expect(400);
      await admin.get('/api/dashboard/weekly?sellerId=juan').expect(400);
      const r = (await director.get('/api/dashboard/weekly').expect(200)).body;
      expect(r.week.current).toBe(true);
      expect(r.week.next).toBeNull();
      // Lo creado en esta prueba cae en la semana actual: nuevos (sin mantenimientos) y en seguimiento
      expect(r.total.newProspects.ids).toContain(mine);
      expect(r.total.following.ids).toContain(mine);
      const names = new Set(r.orders.map((o) => o.clientName));
      expect(names.has('Mantenimiento')).toBe(false);
      const row = r.orders.find((o) => o.id === mine);
      expect(row).toMatchObject({ prospectChannel: 'REFERRAL', daysWithoutContact: 0 });
      expect(row).not.toHaveProperty('profit');
      // Cada vendedor (rol de vendedor) aparece aunque esté en ceros
      expect(r.sellerOptions.length).toBeGreaterThanOrEqual(2);
      expect(r.sellers.some((s) => s.newProspects.ids.includes(mine))).toBe(true);
      // Filtro por vendedor: el otro no ve esa orden
      const v2 = (await admin.get('/api/auth/me').expect(200)).body; // solo para tener un id válido distinto
      const other = (await admin.get(`/api/dashboard/weekly?sellerId=${v2.user.id}`).expect(200)).body;
      expect(other.total.newProspects.ids).not.toContain(mine);
      const past = (await admin.get(`/api/dashboard/weekly?week=${r.week.previous}`).expect(200)).body;
      expect(past.week.next).toBe(r.week.monday);
      expect(past.total.newProspects.ids).not.toContain(mine);
    });
  });
});
