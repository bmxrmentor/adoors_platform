/**
 * Abonos, archivos, documentos y cotizaciones por enlace contra PostgreSQL real y el driver de disco local
 * (que firma y vence las URLs igual que S3).
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { FILE_STORAGE, FileStorage } from '../src/files/file-storage';
import { MSG_PAYMENT_EXCEEDS } from '../src/payments/utils/payment-rules';
import { Agent, CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, withChannel } from './helpers';

const PDF = Buffer.from('%PDF-1.7\n%test\n');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const EXE = Buffer.from('MZ\x90\x00\x03\x00\x00\x00 programa');

describe('Abonos, archivos, documentos y cotizaciones (e2e)', () => {
  let app: NestExpressApplication;
  let root: Agent, admin: Agent, director: Agent, seller1: Agent, seller2: Agent, installer: Agent;
  const q = (sql: string, params: unknown[] = []) => app.get(DataSource).query(sql, params);
  const post = (a: Agent, url: string, body: Record<string, unknown> = {}) => a.post(url).set(CSRF).send(withChannel(url, body));
  const patch = (a: Agent, url: string, body: object) => a.patch(url).set(CSRF).send(body);
  const del = (a: Agent, url: string) => a.delete(url).set(CSRF);

  /** Flujo real: pide la firma y sube directo al almacenamiento; devuelve la clave. */
  const upload = async (a: Agent, purpose: string, ownerId: string, mime: string, body: Buffer, category?: string) => {
    const sign = await post(a, '/api/files/sign', { purpose, ownerId, mime, ...(category ? { category } : {}) }).expect(201);
    await request(app.getHttpServer()).put(sign.body.upload.uploadUrl).set('Content-Type', mime).send(body).expect(204);
    return sign.body.key as string;
  };
  const newOrder = async (agent: Agent, name: string, quoted = 1000) => {
    const id = (await post(agent, '/api/orders', { client: { businessName: name, phone: '6141112233' }, requiredService: name })).body.id as string;
    await patch(admin, `/api/orders/${id}`, { quotedAmount: quoted });
    return id;
  };
  const down = async (id: string) => (await admin.get(`/api/orders/${id}`)).body.downPayment as number;

  let sellerId1: string;
  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
    root = await loginAs(app, SUPERADMIN);
    director = await createStaff(app, root, 'dir@adoors.test', 'DIRECTOR');
    admin = await createStaff(app, root, 'admin@adoors.test', 'ADMIN');
    seller1 = await createStaff(app, root, 'v1@adoors.test', 'SELLER');
    seller2 = await createStaff(app, root, 'v2@adoors.test', 'SELLER');
    installer = await createStaff(app, root, 'inst@adoors.test', 'INSTALLER');
    sellerId1 = (await seller1.get('/api/auth/me')).body.user.id;
  });
  afterAll(async () => app.close());

  describe('abonos', () => {
    let o1: string, o2: string;
    beforeAll(async () => {
      o1 = await newOrder(seller1, 'Cliente uno');
      o2 = await newOrder(seller2, 'Cliente dos');
    });

    it('el vendedor reporta en lo suyo y NO suma al anticipo hasta que se confirme', async () => {
      const r = await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 300, method: 'TRANSFER', note: 'Pagó en la visita' }).expect(201);
      expect(r.body).toMatchObject({ amount: 300, method: 'TRANSFER', status: 'PENDING', reportedByName: 'Usuario SELLER', pendingBalance: 1000 });
      expect(await down(o1)).toBe(0);
    });

    it('orden ajena → 404; instalador y sin sesión → 401', async () => {
      await post(seller2, `/api/orders/${o1}/payment-reports`, { amount: 10 }).expect(404);
      await seller2.get(`/api/orders/${o1}/payment-reports`).expect(404);
      await post(installer, `/api/orders/${o1}/payment-reports`, { amount: 10 }).expect(401);
      await installer.get('/api/payment-reports').expect(401);
      await request(app.getHttpServer()).get('/api/payment-reports').expect(401);
    });

    it('valida el monto: > 0 y a 2 decimales', async () => {
      await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 0 }).expect(400);
      await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: -5 }).expect(400);
      await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 10.123 }).expect(400);
      await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 10, method: 'BITCOIN' }).expect(400);
    });

    it('Administración ve todos los pendientes; el vendedor, solo los suyos', async () => {
      await post(seller2, `/api/orders/${o2}/payment-reports`, { amount: 50 }).expect(201);
      const all = await admin.get('/api/payment-reports').expect(200);
      expect(all.body.total).toBe(2);
      const mine = await seller1.get('/api/payment-reports').expect(200);
      expect(mine.body.items.map((i: any) => i.orderId)).toEqual([o1]);
      expect((await seller1.get(`/api/orders/${o1}/payment-reports`).expect(200)).body.items).toHaveLength(1);
    });

    it('el vendedor no puede revisar (401); confirmar suma al anticipo y deja historial', async () => {
      const id = (await seller1.get('/api/payment-reports')).body.items[0].id;
      await post(seller1, `/api/payment-reports/${id}/review`, { action: 'CONFIRM' }).expect(401);
      const ok = await post(admin, `/api/payment-reports/${id}/review`, { action: 'CONFIRM' }).expect(201);
      expect(ok.body).toMatchObject({ status: 'CONFIRMED', downPayment: 300, pendingBalance: 700 });
      expect(await down(o1)).toBe(300);
      const history = (await admin.get(`/api/orders/${o1}/history`)).body.map((h: any) => h.action);
      expect(history).toEqual(expect.arrayContaining(['PAYMENT_REPORTED', 'PAYMENT_CONFIRMED']));
    });

    it('confirmar dos veces → 409 "ya fue revisado", sin sumar doble', async () => {
      const id = (await seller1.get('/api/payment-reports?status=CONFIRMED')).body.items[0].id;
      const again = await post(director, `/api/payment-reports/${id}/review`, { action: 'CONFIRM' }).expect(409);
      expect(again.body.message).toBe('Este abono ya fue revisado');
      expect(await down(o1)).toBe(300);
    });

    it('dos confirmaciones simultáneas: una gana y la otra recibe 409', async () => {
      const o = await newOrder(seller1, 'Carrera', 1000);
      const id = (await post(seller1, `/api/orders/${o}/payment-reports`, { amount: 400 })).body.id;
      const [a, b] = await Promise.all([
        post(admin, `/api/payment-reports/${id}/review`, { action: 'CONFIRM' }),
        post(director, `/api/payment-reports/${id}/review`, { action: 'CONFIRM' }),
      ]);
      expect([a.status, b.status].sort()).toEqual([201, 409]);
      expect(await down(o)).toBe(400);
    });

    it('un abono que pasa del saldo → 409 con el mensaje de la regla y sigue pendiente', async () => {
      const o = await newOrder(seller1, 'Exceso', 1000);
      const first = (await post(seller1, `/api/orders/${o}/payment-reports`, { amount: 700 })).body.id;
      const second = (await post(seller1, `/api/orders/${o}/payment-reports`, { amount: 400 })).body.id;
      await post(admin, `/api/payment-reports/${first}/review`, { action: 'CONFIRM' }).expect(201);
      const r = await post(admin, `/api/payment-reports/${second}/review`, { action: 'CONFIRM' }).expect(409);
      expect(r.body.message).toBe(MSG_PAYMENT_EXCEEDS);
      expect(await down(o)).toBe(700);
      expect((await admin.get('/api/payment-reports?status=PENDING')).body.items.map((i: any) => i.id)).toContain(second);
    });

    it('rechazar exige motivo; rechazado no suma y queda en el historial', async () => {
      const o = await newOrder(seller1, 'Rechazo');
      const id = (await post(seller1, `/api/orders/${o}/payment-reports`, { amount: 100 })).body.id;
      await post(admin, `/api/payment-reports/${id}/review`, { action: 'REJECT' }).expect(400);
      await post(admin, `/api/payment-reports/${id}/review`, { action: 'REJECT', reason: '   ' }).expect(400);
      const r = await post(admin, `/api/payment-reports/${id}/review`, { action: 'REJECT', reason: 'No llegó el depósito' }).expect(201);
      expect(r.body).toMatchObject({ status: 'REJECTED', rejectionReason: 'No llegó el depósito' });
      expect(await down(o)).toBe(0);
      expect((await seller1.get('/api/payment-reports?status=REJECTED')).body.items[0].rejectionReason).toBe('No llegó el depósito');
      await post(admin, `/api/payment-reports/${id}/review`, { action: 'CONFIRM' }).expect(409);
    });

    it('no se reporta en órdenes rechazadas', async () => {
      const o = await newOrder(seller1, 'Perdida');
      await post(admin, `/api/orders/${o}/stage`, { status: 'REJECTED', rejectionReason: 'PRICE', rejectionNote: 'Muy caro' });
      await post(seller1, `/api/orders/${o}/payment-reports`, { amount: 10 }).expect(409);
    });
  });

  describe('archivos y comprobantes', () => {
    let o1: string, o2: string;
    beforeAll(async () => {
      o1 = await newOrder(seller1, 'Con foto');
      o2 = await newOrder(seller2, 'Otra');
    });

    it('sube directo, el reporte guarda la CLAVE y se lee con URL firmada de 5 min', async () => {
      const key = await upload(seller1, 'PAYMENT_RECEIPT', o1, 'image/png', PNG);
      expect(key).toMatch(new RegExp(`^abonos/${o1}/[0-9a-f-]{36}\\.png$`));
      const r = await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 50, receiptKey: key }).expect(201);
      expect(r.body.receiptKey).toBe(key);
      const u = await seller1.get('/api/files/url').query({ key }).expect(200);
      expect(u.body.expiresInSeconds).toBe(300);
      const file = await request(app.getHttpServer()).get(u.body.url).expect(200);
      expect(file.headers['content-type']).toContain('image/png');
      expect(Buffer.from(file.body).equals(PNG)).toBe(true);
      // Administración también; otro vendedor → 404
      await admin.get('/api/files/url').query({ key }).expect(200);
      await seller2.get('/api/files/url').query({ key }).expect(404);
      await installer.get('/api/files/url').query({ key }).expect(404);
    });

    it('la cotización PDF migrada (order-quotes/<folio>) la abre Administración y el vendedor dueño; lo ajeno → 404', async () => {
      const [{ folio }] = await q('select folio from orders where id = $1', [o1]);
      const key = `order-quotes/${folio}/1792599179294.pdf`;
      await app.get<FileStorage>(FILE_STORAGE).put({ key, body: PDF, mime: 'application/pdf' });
      const u = await seller1.get('/api/files/url').query({ key }).expect(200);
      const file = await request(app.getHttpServer()).get(u.body.url).expect(200);
      expect(file.headers['content-type']).toContain('application/pdf');
      await admin.get('/api/files/url').query({ key }).expect(200);
      await director.get('/api/files/url').query({ key }).expect(200);
      await seller2.get('/api/files/url').query({ key }).expect(404);
      await installer.get('/api/files/url').query({ key }).expect(404);
      await seller1.get('/api/files/url').query({ key: `order-quotes/ORD-000000-0000/x.pdf` }).expect(404);
    });

    it('la URL firmada se rechaza si se altera la firma o la clave', async () => {
      const key = await upload(seller1, 'PAYMENT_RECEIPT', o1, 'image/png', PNG);
      const { url } = (await seller1.get('/api/files/url').query({ key })).body;
      await request(app.getHttpServer()).get(url.replace(/sig=[0-9a-f]+/, 'sig=00')).expect(404);
      await request(app.getHttpServer()).get(url.replace(/%2F[0-9a-f-]{36}/, '%2Fotra')).expect(404);
    });

    it('un archivo .pdf con bytes de ejecutable → 400 y se borra', async () => {
      const key = await upload(seller1, 'PAYMENT_RECEIPT', o1, 'application/pdf', EXE);
      const r = await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 10, receiptKey: key }).expect(400);
      expect(r.body.message).toMatch(/no coincide/);
      await seller1.get('/api/files/url').query({ key }).expect(404);
    });

    it('no se puede reclamar el archivo de otra orden ni inventar claves', async () => {
      const foreign = await upload(seller2, 'PAYMENT_RECEIPT', o2, 'image/png', PNG);
      await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 10, receiptKey: foreign }).expect(400);
      await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 10, receiptKey: `abonos/${o1}/no-existe.png` }).expect(400);
      await post(seller1, `/api/orders/${o1}/payment-reports`, { amount: 10, receiptKey: `abonos/${o1}/../x.png` }).expect(400);
    });

    it('la firma exige permiso sobre el dueño y un tipo permitido', async () => {
      await post(seller1, '/api/files/sign', { purpose: 'PAYMENT_RECEIPT', ownerId: o2, mime: 'image/png' }).expect(404);
      await post(seller1, '/api/files/sign', { purpose: 'PAYMENT_RECEIPT', ownerId: o1, mime: 'text/html' }).expect(400);
      await post(seller1, '/api/files/sign', { purpose: 'PAYMENT_RECEIPT', ownerId: o1, mime: 'application/x-msdownload' }).expect(400);
      await post(seller1, '/api/files/sign', { purpose: 'DOCUMENT', ownerId: sellerId1, mime: 'application/pdf' }).expect(404);
      await post(installer, '/api/files/sign', { purpose: 'PAYMENT_RECEIPT', ownerId: o1, mime: 'image/png' }).expect(404);
      await request(app.getHttpServer()).post('/api/files/sign').set(CSRF).send({}).expect(401);
      await post(admin, '/api/files/sign', { purpose: 'OTRO', ownerId: o1, mime: 'image/png' }).expect(400);
    });

    it('la subida local no acepta firmas ajenas ni se salta el CSRF de la API', async () => {
      const sign = await post(seller1, '/api/files/sign', { purpose: 'PAYMENT_RECEIPT', ownerId: o1, mime: 'image/png' });
      const other = sign.body.upload.uploadUrl.replace(/abonos%2F[^%]+%2F[0-9a-f-]{36}/, `abonos%2F${o1}%2Fotra`);
      await request(app.getHttpServer()).put(other).set('Content-Type', 'image/png').send(PNG).expect(400);
      await post(seller1, '/api/files/sign', { purpose: 'PAYMENT_RECEIPT', ownerId: o1, mime: 'image/png' }).expect(201);
      await seller1.post('/api/files/sign').send({ purpose: 'PAYMENT_RECEIPT', ownerId: o1, mime: 'image/png' }).expect(403);
    });
  });

  describe('documentos', () => {
    let adminId: string;
    beforeAll(async () => { adminId = (await admin.get('/api/auth/me')).body.user.id; });

    it('Administración sube un PDF y todo el equipo lo ve y lo abre', async () => {
      const key = await upload(admin, 'DOCUMENT', adminId, 'application/pdf', PDF, 'CATALOGS');
      const doc = await post(admin, '/api/documents', { title: 'Catálogo de puertas 2026', description: 'Precios de lista', category: 'CATALOGS', fileKey: key, fileName: 'catalogo.pdf' }).expect(201);
      expect(doc.body).toMatchObject({ title: 'Catálogo de puertas 2026', category: 'CATALOGS', sizeBytes: PDF.length, uploadedByName: 'Usuario ADMIN' });
      for (const who of [seller1, installer, director]) {
        expect((await who.get('/api/documents').expect(200)).body.items).toHaveLength(1);
        await who.get('/api/files/url').query({ key }).expect(200);
      }
      await request(app.getHttpServer()).get('/api/documents').expect(401);
    });

    it('vendedor e instalador no suben ni borran (401); búsqueda y categoría filtran', async () => {
      await post(seller1, '/api/documents', { title: 'X', fileKey: 'documents/x/y.pdf', fileName: 'y.pdf' }).expect(401);
      await post(installer, '/api/documents', { title: 'X', fileKey: 'documents/x/y.pdf', fileName: 'y.pdf' }).expect(401);
      const key = await upload(admin, 'DOCUMENT', adminId, 'application/pdf', PDF);
      await post(admin, '/api/documents', { title: 'Guía de instalación', category: 'GUIDES', fileKey: key, fileName: 'guia.pdf' }).expect(201);
      const id = (await admin.get('/api/documents')).body.items[0].id;
      await del(seller1, `/api/documents/${id}`).expect(401);
      expect((await seller1.get('/api/documents?q=instalaci').expect(200)).body.items.map((d: any) => d.title)).toEqual(['Guía de instalación']);
      expect((await seller1.get('/api/documents?category=CATALOGS')).body.items).toHaveLength(1);
      expect((await seller1.get('/api/documents?q=100%25')).body.items).toHaveLength(0);
      await seller1.get('/api/documents?category=NADA').expect(400);
    });

    it('no acepta imágenes ni la clave de otra persona; con bytes falsos → 400', async () => {
      await post(admin, '/api/files/sign', { purpose: 'DOCUMENT', ownerId: adminId, mime: 'image/png' }).expect(400);
      await post(admin, '/api/files/sign', { purpose: 'DOCUMENT', ownerId: sellerId1, mime: 'application/pdf' }).expect(400);
      const fake = await upload(admin, 'DOCUMENT', adminId, 'application/pdf', EXE);
      await post(admin, '/api/documents', { title: 'Falso', fileKey: fake, fileName: 'falso.pdf' }).expect(400);
      await post(admin, '/api/documents', { title: 'Ajeno', fileKey: `documents/${sellerId1}/abc.pdf`, fileName: 'a.pdf' }).expect(400);
    });

    it('borrar quita el registro y el archivo', async () => {
      const key = await upload(admin, 'DOCUMENT', adminId, 'application/pdf', PDF);
      const id = (await post(admin, '/api/documents', { title: 'Temporal', fileKey: key, fileName: 't.pdf' })).body.id;
      await del(admin, `/api/documents/${id}`).expect(204);
      await del(admin, `/api/documents/${id}`).expect(404);
      await admin.get('/api/files/url').query({ key }).expect(404);
    });
  });

  describe('cotizaciones al cliente por enlace', () => {
    let clientId: string, quoteId: string, quoteKey: string, token: string;
    const tokenOf = (url: string) => url.split('/api/public/quotes/')[1];

    beforeAll(async () => {
      clientId = (await post(seller1, '/api/clients', { businessName: 'Cliente cotizado' })).body.id;
      quoteKey = await upload(admin, 'CLIENT_QUOTE', clientId, 'application/pdf', PDF);
    });

    it('solo Administración las gestiona', async () => {
      await seller1.get(`/api/clients/${clientId}/quotes`).expect(401);
      await post(seller1, `/api/clients/${clientId}/quotes`, { fileKey: quoteKey, fileName: 'c.pdf' }).expect(401);
      await post(seller1, '/api/files/sign', { purpose: 'CLIENT_QUOTE', ownerId: clientId, mime: 'application/pdf' }).expect(404);
      const r = await post(admin, `/api/clients/${clientId}/quotes`, { fileKey: quoteKey, fileName: 'cotizacion-1.pdf' }).expect(201);
      quoteId = r.body.id;
      expect(r.body).toMatchObject({ fileName: 'cotizacion-1.pdf', shared: false });
      expect((await admin.get(`/api/clients/${clientId}/quotes`)).body.items).toHaveLength(1);
      await seller1.get('/api/files/url').query({ key: quoteKey }).expect(404);
      await admin.get('/api/files/url').query({ key: quoteKey }).expect(200);
      await admin.get(`/api/clients/00000000-0000-4000-8000-000000000000/quotes`).expect(404);
    });

    it('el enlace vigente abre el PDF sin sesión (redirige a una URL firmada)', async () => {
      await post(seller1, `/api/quotes/${quoteId}/share`).expect(401);
      const s = await post(admin, `/api/quotes/${quoteId}/share`).expect(201);
      token = tokenOf(s.body.url);
      expect(token).toHaveLength(43);
      const days = (new Date(s.body.expiresAt).getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29.9);
      expect(days).toBeLessThan(30.1);
      const go = await request(app.getHttpServer()).get(`/api/public/quotes/${token}`).expect(302);
      expect(go.headers['cache-control']).toContain('no-store');
      const file = await request(app.getHttpServer()).get(go.headers.location).expect(200);
      expect(Buffer.from(file.body).equals(PDF)).toBe(true);
    });

    it('en la base solo vive el hash del token', async () => {
      const [row] = await q('SELECT "shareTokenHash" h FROM client_quotes WHERE id = $1', [quoteId]);
      expect(row.h).toMatch(/^[0-9a-f]{64}$/);
      expect(row.h).not.toContain(token);
      expect(JSON.stringify(await q('SELECT * FROM client_quotes'))).not.toContain(token);
    });

    it('vencido, desconocido o con forma rara → 404', async () => {
      await q(`UPDATE client_quotes SET "shareExpiresAt" = now() - interval '1 second' WHERE id = $1`, [quoteId]);
      await request(app.getHttpServer()).get(`/api/public/quotes/${token}`).expect(404);
      await request(app.getHttpServer()).get(`/api/public/quotes/${'a'.repeat(43)}`).expect(404);
      await request(app.getHttpServer()).get('/api/public/quotes/abc').expect(404);
    });

    it('renovar da un token nuevo y deja inservible el anterior', async () => {
      const again = await post(admin, `/api/quotes/${quoteId}/share`, { days: 7 }).expect(201);
      const fresh = tokenOf(again.body.url);
      expect(fresh).not.toBe(token);
      await request(app.getHttpServer()).get(`/api/public/quotes/${token}`).expect(404);
      await request(app.getHttpServer()).get(`/api/public/quotes/${fresh}`).expect(302);
      expect((await admin.get(`/api/clients/${clientId}/quotes`)).body.items[0].shared).toBe(true);
      await post(admin, `/api/quotes/${quoteId}/share`, { days: 500 }).expect(400);
    });

    it('borrar la cotización mata el enlace y el archivo', async () => {
      const fresh = tokenOf((await post(admin, `/api/quotes/${quoteId}/share`)).body.url);
      await del(seller1, `/api/quotes/${quoteId}`).expect(401);
      await del(admin, `/api/quotes/${quoteId}`).expect(204);
      await request(app.getHttpServer()).get(`/api/public/quotes/${fresh}`).expect(404);
      await admin.get('/api/files/url').query({ key: quoteKey }).expect(404);
    });
  });
});
