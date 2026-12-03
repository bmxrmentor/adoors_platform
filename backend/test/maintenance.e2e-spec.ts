/**
 * Seguimiento de mantenimiento contra PostgreSQL real: ventana de 5 meses, historial con autor, alcance por rol,
 * mantenimiento posterior, corte inicial y que la fecha de instalación salga de la evidencia (no de una edición).
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { Agent, CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, withChannel } from './helpers';

describe('Seguimiento de mantenimiento (e2e)', () => {
  let app: NestExpressApplication;
  let root: Agent, admin: Agent, director: Agent, seller1: Agent, seller2: Agent, installer: Agent;
  let installerId: string;
  const ids: Record<string, string> = {};

  const post = (a: Agent, url: string, body: Record<string, unknown> = {}) => a.post(url).set(CSRF).send(withChannel(url, body));
  const patch = (a: Agent, url: string, body: object) => a.patch(url).set(CSRF).send(body);
  const del = (a: Agent, url: string) => a.delete(url).set(CSRF);
  const put = (a: Agent, url: string, body: object) => a.put(url).set(CSRF).send(body);
  const q = (sql: string, params: unknown[] = []) => app.get(DataSource).query(sql, params);
  const names = (body: any) => body.items.map((r: any) => r.client.businessName);
  const monthsAgo = (months: number, extraDays = 0) => new Date(Date.now() - (months * 30 + extraDays) * 86_400_000).toISOString();

  /** Crea una orden de `agent`, la deja instalada y le pone la fecha de instalación indicada. */
  const installed = async (agent: Agent, name: string, installedAt: string, body: object = {}) => {
    const id = (await post(agent, '/api/orders', { client: { businessName: name, phone: '6141112233' }, requiredService: name, ...body })).body.id as string;
    await patch(admin, `/api/orders/${id}`, { quotedAmount: 1000 });
    await post(admin, `/api/orders/${id}/stage`, { status: 'APPROVED' });
    await post(admin, `/api/orders/${id}/stage`, { status: 'INSTALLED' }).expect(201);
    await q(`UPDATE orders SET "completedAt" = $1, "stageChangedAt" = $1 WHERE id = $2`, [installedAt, id]);
    return id;
  };

  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
    root = await loginAs(app, SUPERADMIN);
    director = await createStaff(app, root, 'dir@adoors.test', 'DIRECTOR');
    admin = await createStaff(app, root, 'admin@adoors.test', 'ADMIN');
    seller1 = await createStaff(app, root, 'v1@adoors.test', 'SELLER');
    seller2 = await createStaff(app, root, 'v2@adoors.test', 'SELLER');
    installer = await createStaff(app, root, 'inst@adoors.test', 'INSTALLER');
    installerId = (await installer.get('/api/auth/me')).body.user.id;

    ids.A = await installed(seller1, 'A hace 5 meses y medio', monthsAgo(5, 15));
    ids.B = await installed(seller1, 'B hace 8 meses', monthsAgo(8));
    ids.C = await installed(seller2, 'C hace 4 meses', monthsAgo(4));
    ids.D = await installed(seller2, 'D de otro vendedor, hace 7 meses', monthsAgo(7));
    ids.M = await installed(seller1, 'M es un mantenimiento', monthsAgo(6), { serviceType: 'MAINTENANCE' });
    ids.W = await installed(seller1, 'W garantía', monthsAgo(6));
    await patch(admin, `/api/orders/${ids.W}`, { isWarranty: true });
  });
  afterAll(async () => app.close());

  describe('quién entra y qué se ve', () => {
    it('instalador y sin sesión → 401', async () => {
      await installer.get('/api/maintenance/follow-up').expect(401);
      await request(app.getHttpServer()).get('/api/maintenance/follow-up').expect(401);
    });

    it('pendientes: instaladas hace 5 meses o más, la más atrasada primero; no entran las de 4 meses, mantenimientos ni garantías', async () => {
      const { body } = await admin.get('/api/maintenance/follow-up').expect(200);
      expect(names(body)).toEqual(['B hace 8 meses', 'D de otro vendedor, hace 7 meses', 'A hace 5 meses y medio']);
      expect(body.items[0]).toMatchObject({ state: 'PENDING', monthsSince: 7, contactedAt: null });
      expect(body.items[2].monthsSince).toBe(5);
      expect(body.counts).toEqual({ pending: 3, history: 0 });
      // sin montos, costos ni comisiones
      expect(JSON.stringify(body)).not.toMatch(/quotedAmount|downPayment|materials|labor|commission|profit/i);
    });

    it('el vendedor solo ve los clientes de SUS órdenes', async () => {
      expect(names((await seller1.get('/api/maintenance/follow-up').expect(200)).body)).toEqual(['B hace 8 meses', 'A hace 5 meses y medio']);
      expect(names((await seller2.get('/api/maintenance/follow-up').expect(200)).body)).toEqual(['D de otro vendedor, hace 7 meses']);
    });

    it('la fecha de instalación sale de la evidencia de cierre, no de una edición posterior', async () => {
      // C está instalada hace 4 meses (no entra); su evidencia más reciente dice que se instaló hace ~6.5 meses → entra
      await q(`INSERT INTO installation_evidence ("orderId", "installerId", "completedAt") VALUES ($1, $2, $3)`, [ids.C, installerId, monthsAgo(6, 20)]);
      await patch(admin, `/api/orders/${ids.C}`, { notes: 'editada hoy' }); // editar no la mueve
      const { body } = await admin.get('/api/maintenance/follow-up').expect(200);
      expect(names(body)).toContain('C hace 4 meses');
      expect(body.items.find((r: any) => r.client.businessName === 'C hace 4 meses').monthsSince).toBe(6);
    });

    it('paginación', async () => {
      const p1 = (await admin.get('/api/maintenance/follow-up?limit=2&page=1').expect(200)).body;
      const p2 = (await admin.get('/api/maintenance/follow-up?limit=2&page=2').expect(200)).body;
      expect(p1.items).toHaveLength(2);
      expect(p2.items).toHaveLength(2);
      expect(p1.total).toBe(4);
      await admin.get('/api/maintenance/follow-up?tab=OTRA').expect(400);
    });
  });

  describe('marcar como contactado', () => {
    it('pasa a Historial con quién y cuándo; es idempotente y conserva al primer autor', async () => {
      const first = await post(seller1, `/api/maintenance/follow-up/${ids.A}/contact`, { note: 'Le marqué, quiere cotización' }).expect(201);
      expect(first.body).toMatchObject({ state: 'CONTACTED', note: 'Le marqué, quiere cotización' });
      expect(first.body.contactedAt).toBeTruthy();
      const author = first.body.contactedBy.fullName;
      const again = await post(admin, `/api/maintenance/follow-up/${ids.A}/contact`, { note: 'otra nota' }).expect(201);
      expect(again.body.contactedBy.fullName).toBe(author); // no cambia el autor original
      expect(again.body.note).toBe('Le marqué, quiere cotización');

      const pending = (await admin.get('/api/maintenance/follow-up').expect(200)).body;
      expect(names(pending)).not.toContain('A hace 5 meses y medio');
      const history = (await admin.get('/api/maintenance/follow-up?tab=HISTORY').expect(200)).body;
      expect(names(history)).toEqual(['A hace 5 meses y medio']);
      expect(history.counts).toEqual({ pending: 3, history: 1 });
    });

    it('el historial deja quién lo marcó', async () => {
      const h = (await admin.get(`/api/orders/${ids.A}/history`).expect(200)).body;
      const entry = h.find((e: any) => e.action === 'FOLLOW_UP_CONTACTED');
      expect(entry.userName).toBeTruthy();
    });

    it('orden ajena → 404; no candidata (mantenimiento, garantía, de 4 meses) → 409', async () => {
      await post(seller2, `/api/maintenance/follow-up/${ids.B}/contact`).expect(404);
      await post(seller1, `/api/maintenance/follow-up/${ids.M}/contact`).expect(409);
      await post(seller1, `/api/maintenance/follow-up/${ids.W}/contact`).expect(409);
      await post(admin, `/api/maintenance/follow-up/00000000-0000-4000-8000-000000000000/contact`).expect(404);
      await post(installer, `/api/maintenance/follow-up/${ids.B}/contact`).expect(401);
    });

    it('solo Administración deshace la marca; vuelve a Pendientes', async () => {
      await del(seller1, `/api/maintenance/follow-up/${ids.A}/contact`).expect(401);
      await del(admin, `/api/maintenance/follow-up/${ids.A}/contact`).expect(200);
      expect(names((await admin.get('/api/maintenance/follow-up').expect(200)).body)).toContain('A hace 5 meses y medio');
      await del(admin, `/api/maintenance/follow-up/${ids.A}/contact`).expect(404); // ya no tiene marca
    });
  });

  describe('mantenimiento agendado', () => {
    it('crear un mantenimiento del mismo cliente saca la orden de Pendientes y la pasa a Historial sola', async () => {
      const clientId = (await admin.get(`/api/orders/${ids.B}`)).body.client.id;
      await post(seller1, '/api/orders', { clientId, requiredService: 'Mantenimiento preventivo', serviceType: 'MAINTENANCE' }).expect(201);
      expect(names((await seller1.get('/api/maintenance/follow-up').expect(200)).body)).not.toContain('B hace 8 meses');
      const history = (await seller1.get('/api/maintenance/follow-up?tab=HISTORY').expect(200)).body;
      expect(history.items.find((r: any) => r.client.businessName === 'B hace 8 meses').state).toBe('MAINTENANCE_SCHEDULED');
      await post(seller1, `/api/maintenance/follow-up/${ids.B}/contact`).expect(409); // ya tiene mantenimiento
    });
  });

  describe('corte inicial (followUpSince)', () => {
    it('solo Dirección y Superadmin lo cambian; lo anterior al corte no se muestra', async () => {
      await put(admin, '/api/maintenance/follow-up/since', { since: '2026-01-01' }).expect(401);
      await put(seller1, '/api/maintenance/follow-up/since', { since: '2026-01-01' }).expect(401);
      await put(director, '/api/maintenance/follow-up/since', { since: 'mañana' }).expect(400);
      await put(director, '/api/maintenance/follow-up/since', { since: '2026-02-31' }).expect(400);

      const cut = new Date(Date.now() - 205 * 86_400_000).toISOString().slice(0, 10); // hace ~6.8 meses
      await put(director, '/api/maintenance/follow-up/since', { since: cut }).expect(200);
      const { body } = await admin.get('/api/maintenance/follow-up').expect(200);
      expect(body.since).toBe(cut);
      expect(names(body)).not.toContain('B hace 8 meses'); // anterior al corte
      expect(names(body)).toContain('C hace 4 meses'); // evidencia de hace ~6.5 meses: dentro del corte

      await put(root, '/api/maintenance/follow-up/since', { since: null }).expect(200);
      expect((await admin.get('/api/maintenance/follow-up/since').expect(200)).body.since).toBeNull();
    });
  });
});
