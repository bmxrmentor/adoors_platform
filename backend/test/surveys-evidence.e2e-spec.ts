/**
 * Levantamientos, evidencia de instalación y agenda del instalador contra PostgreSQL real y el driver local
 * (que firma y vence las URLs igual que S3).
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { Agent, CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, withChannel } from './helpers';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const EXE = Buffer.from('MZ\x90\x00\x03\x00\x00\x00 programa');

describe('Levantamientos y evidencias (e2e)', () => {
  let app: NestExpressApplication;
  let root: Agent, admin: Agent, seller1: Agent, seller2: Agent, installer: Agent, installer2: Agent;
  let installerId: string;
  const q = (sql: string, params: unknown[] = []) => app.get(DataSource).query(sql, params);
  const post = (a: Agent, url: string, body: Record<string, unknown> = {}) => a.post(url).set(CSRF).send(withChannel(url, body));
  const put = (a: Agent, url: string, body: object) => a.put(url).set(CSRF).send(body);
  const patch = (a: Agent, url: string, body: object) => a.patch(url).set(CSRF).send(body);
  const status = async (id: string) => (await admin.get(`/api/orders/${id}`)).body.status as string;

  const upload = async (a: Agent, purpose: string, ownerId: string, mime = 'image/png', body: Buffer = PNG) => {
    const sign = await post(a, '/api/files/sign', { purpose, ownerId, mime }).expect(201);
    await request(app.getHttpServer()).put(sign.body.upload.uploadUrl).set('Content-Type', mime).send(body).expect(204);
    return sign.body.key as string;
  };
  const newOrder = async (agent: Agent, name: string, body: object = {}) =>
    (await post(agent, '/api/orders', { client: { businessName: name, phone: '6141112233' }, requiredService: name, ...body }).expect(201)).body.id as string;
  const survey = (over: object = {}) => ({ equipmentTypes: ['Puerta enrollable'], measurements: [{ width: '3.20', height: '2 m 50', equipment: 'Puerta' }], sellerNotes: 'Hay poste', ...over });
  /** Orden aprobada y asignada al instalador, lista para instalar. */
  const approved = async (name: string, who = installerId) => {
    const id = await newOrder(seller1, name);
    await patch(admin, `/api/orders/${id}`, { quotedAmount: 5000, installerId: who });
    await post(admin, `/api/orders/${id}/stage`, { status: 'APPROVED' }).expect(201);
    return id;
  };

  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
    root = await loginAs(app, SUPERADMIN);
    admin = await createStaff(app, root, 'admin@adoors.test', 'ADMIN');
    seller1 = await createStaff(app, root, 'v1@adoors.test', 'SELLER');
    seller2 = await createStaff(app, root, 'v2@adoors.test', 'SELLER');
    installer = await createStaff(app, root, 'inst@adoors.test', 'INSTALLER');
    installer2 = await createStaff(app, root, 'inst2@adoors.test', 'INSTALLER');
    installerId = (await installer.get('/api/auth/me')).body.user.id;
  });
  afterAll(async () => app.close());

  describe('levantamiento', () => {
    let o: string;
    beforeAll(async () => { o = await newOrder(seller1, 'Con levantamiento'); });

    it('sin levantamiento: GET responde survey null con el tipo de servicio', async () => {
      const r = await seller1.get(`/api/orders/${o}/survey`).expect(200);
      expect(r.body).toEqual({ serviceType: 'EQUIPMENT_SALE', survey: null });
    });

    it('el primero pasa la orden de Nuevo contacto a Esperando cotización; editar no mueve la etapa', async () => {
      expect(await status(o)).toBe('NEW_CONTACT');
      const photo = await upload(seller1, 'SURVEY_PHOTO', o);
      const r = await put(seller1, `/api/orders/${o}/survey`, survey({ photoKeys: [photo] })).expect(200);
      expect(r.body.survey).toMatchObject({ equipmentTypes: ['Puerta enrollable'], editedByAdmin: false, photoKeys: [photo] });
      expect(r.body.survey.measurements).toEqual([{ width: '3.20', height: '2 m 50', equipment: 'Puerta' }]);
      expect(await status(o)).toBe('WAITING_QUOTE');
      await post(admin, `/api/orders/${o}/stage`, { status: 'QUOTE_SENT' }).expect(201);
      await put(seller1, `/api/orders/${o}/survey`, survey({ sellerNotes: 'Cambió', photoKeys: [photo] })).expect(200);
      expect(await status(o)).toBe('QUOTE_SENT');
      expect(await q('SELECT count(*)::int n FROM surveys WHERE "orderId" = $1', [o])).toEqual([{ n: 1 }]);
    });

    it('portada: el tablero de Administración trae la primera foto del levantamiento; el vendedor y el detalle no', async () => {
      const photo = (await admin.get(`/api/orders/${o}/survey`).expect(200)).body.survey.photoKeys[0];
      const card = (await admin.get('/api/orders/board').expect(200)).body.items.find((x) => x.id === o);
      expect(card.coverKey).toBe(photo);
      const other = (await admin.get('/api/orders/board').expect(200)).body.items.find((x) => x.id !== o && !x.coverKey);
      if (other) expect(other.coverKey).toBeNull();
      expect((await seller1.get('/api/orders/board').expect(200)).body.items.find((x) => x.id === o)).not.toHaveProperty('coverKey');
      expect((await admin.get(`/api/orders/${o}`).expect(200)).body).not.toHaveProperty('coverKey');
      // Administración puede abrir esa foto
      await admin.get('/api/files/url').query({ key: photo }).expect(200);
    });

    it('lo ajeno es 404; instalador solo lee el suyo y no escribe', async () => {
      await seller2.get(`/api/orders/${o}/survey`).expect(404);
      await put(seller2, `/api/orders/${o}/survey`, survey()).expect(404);
      await installer.get(`/api/orders/${o}/survey`).expect(404); // no está asignado
      await put(installer, `/api/orders/${o}/survey`, survey()).expect(401);
    });

    it('valida equipos y medidas (texto libre vale; a medias no)', async () => {
      const o2 = await newOrder(seller1, 'Validación');
      await put(seller1, `/api/orders/${o2}/survey`, survey({ equipmentTypes: [] })).expect(400);
      await put(seller1, `/api/orders/${o2}/survey`, survey({ measurements: [] })).expect(400);
      await put(seller1, `/api/orders/${o2}/survey`, survey({ measurements: [{ width: '3', height: '' }] })).expect(400);
      expect(await status(o2)).toBe('NEW_CONTACT');
      expect(await q('SELECT count(*)::int n FROM surveys WHERE "orderId" = $1', [o2])).toEqual([{ n: 0 }]);
    });

    it('accesorios van sin medidas y el vendedor puede cambiar el tipo de servicio', async () => {
      const o3 = await newOrder(seller1, 'Accesorios');
      const r = await put(seller1, `/api/orders/${o3}/survey`, { serviceType: 'ACCESSORIES_SALE', equipmentTypes: ['2 × Control remoto'], measurements: [{ width: '9', height: '9' }] }).expect(200);
      expect(r.body).toMatchObject({ serviceType: 'ACCESSORIES_SALE' });
      expect(r.body.survey.measurements).toEqual([]);
      expect((await admin.get(`/api/orders/${o3}`)).body.serviceType).toBe('ACCESSORIES_SALE');
    });

    it('Administración edita: queda marcado, con el antes y el después; el vendedor no lo borra', async () => {
      await put(admin, `/api/orders/${o}/survey`, survey({ equipmentTypes: ['Puerta seccional'], sellerNotes: 'Admin corrigió' })).expect(200);
      expect((await seller1.get(`/api/orders/${o}/survey`)).body.survey.editedByAdmin).toBe(true);
      await put(seller1, `/api/orders/${o}/survey`, survey()).expect(200);
      expect((await seller1.get(`/api/orders/${o}/survey`)).body.survey.editedByAdmin).toBe(true);
      const log = (await admin.get(`/api/orders/${o}/history`)).body.find((h: any) => h.action === 'SURVEY_UPDATED' && h.detail.editedByAdmin);
      expect(log.detail.before.equipmentTypes).toEqual(['Puerta enrollable']);
      expect(log.detail.after.equipmentTypes).toEqual(['Puerta seccional']);
    });

    it('fotos: solo de la orden, reales, y se leen por permiso de orden', async () => {
      const o4 = await newOrder(seller1, 'Fotos');
      const other = await newOrder(seller2, 'Ajena');
      const foreign = await upload(seller2, 'SURVEY_PHOTO', other);
      await put(seller1, `/api/orders/${o4}/survey`, survey({ photoKeys: [foreign] })).expect(400);
      const fake = await upload(seller1, 'SURVEY_PHOTO', o4, 'image/png', EXE);
      await put(seller1, `/api/orders/${o4}/survey`, survey({ photoKeys: [fake] })).expect(400);
      await put(seller1, `/api/orders/${o4}/survey`, survey({ photoKeys: ['surveys/x/../y.png'] })).expect(400);
      await post(seller1, '/api/files/sign', { purpose: 'SURVEY_PHOTO', ownerId: other, mime: 'image/png' }).expect(404);
      await post(seller1, '/api/files/sign', { purpose: 'SURVEY_PHOTO', ownerId: o4, mime: 'application/pdf' }).expect(400);

      const good = await upload(seller1, 'SURVEY_PHOTO', o4);
      await put(seller1, `/api/orders/${o4}/survey`, survey({ photoKeys: [good] })).expect(200);
      await seller1.get('/api/files/url').query({ key: good }).expect(200);
      await admin.get('/api/files/url').query({ key: good }).expect(200);
      await seller2.get('/api/files/url').query({ key: good }).expect(404);
      await installer.get('/api/files/url').query({ key: good }).expect(404);
      // Asignada al instalador: ahora sí la lee
      await patch(admin, `/api/orders/${o4}`, { installerId });
      await installer.get('/api/files/url').query({ key: good }).expect(200);
      await installer2.get('/api/files/url').query({ key: good }).expect(404);
      // Quitar la foto la borra del almacenamiento
      await put(seller1, `/api/orders/${o4}/survey`, survey({ photoKeys: [] })).expect(200);
      await admin.get('/api/files/url').query({ key: good }).expect(404);
    });
  });

  describe('evidencia y agenda', () => {
    it('subir foto a una orden que no es del instalador → 404 antes de firmar', async () => {
      const mine = await approved('Mía');
      const theirs = await approved('De otro', (await installer2.get('/api/auth/me')).body.user.id);
      await post(installer, '/api/files/sign', { purpose: 'EVIDENCE_PHOTO', ownerId: theirs, mime: 'image/png' }).expect(404);
      await post(installer, '/api/files/sign', { purpose: 'EVIDENCE_PHOTO', ownerId: mine, mime: 'application/pdf' }).expect(400);
      await post(installer, '/api/files/sign', { purpose: 'EVIDENCE_PHOTO', ownerId: mine, mime: 'image/png' }).expect(201);
      await post(seller1, '/api/files/sign', { purpose: 'EVIDENCE_PHOTO', ownerId: mine, mime: 'image/png' }).expect(404);
    });

    it('Terminar registra fotos antes/después y pasa a Instalada (completedAt del servidor)', async () => {
      const id = await approved('Terminar');
      const after = await upload(installer, 'EVIDENCE_PHOTO', id);
      const before = await upload(installer, 'EVIDENCE_PHOTO', id);
      const r = await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [after], beforePhotoKeys: [before], closingComments: 'Todo listo' }).expect(201);
      expect(r.body).toMatchObject({ photoKeys: [after], beforePhotoKeys: [before], closingComments: 'Todo listo', orderStatus: 'INSTALLED', installerName: 'Usuario INSTALLER' });
      expect(await status(id)).toBe('INSTALLED');
      expect((await admin.get(`/api/orders/${id}`)).body.completedAt).toBeTruthy();
      // lo ven el vendedor dueño y Administración; otro vendedor no
      expect((await seller1.get(`/api/orders/${id}/evidence`).expect(200)).body.items).toHaveLength(1);
      await admin.get(`/api/orders/${id}/evidence`).expect(200);
      await seller2.get(`/api/orders/${id}/evidence`).expect(404);
      await installer2.get(`/api/orders/${id}/evidence`).expect(404);
      await seller1.get('/api/files/url').query({ key: after }).expect(200);
      const actions = (await admin.get(`/api/orders/${id}/history`)).body.map((h: any) => h.action);
      expect(actions).toEqual(expect.arrayContaining(['EVIDENCE_UPLOADED', 'ORDER_STAGE_CHANGED']));
      // ya instalada: no se vuelve a cerrar
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [after] }).expect(409);
    });

    it('la evidencia es obligatoria y se verifica: sin fotos, ajenas o falsas → 400 y la orden no se mueve', async () => {
      const id = await approved('Validar');
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [] }).expect(400);
      await post(installer, `/api/orders/${id}/evidence`, {}).expect(400);
      const otherOrder = await approved('Otra mía');
      const foreign = await upload(installer, 'EVIDENCE_PHOTO', otherOrder);
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [foreign] }).expect(400);
      const fake = await upload(installer, 'EVIDENCE_PHOTO', id, 'image/png', EXE);
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [fake] }).expect(400);
      expect(await status(id)).toBe('APPROVED');
      expect(await q('SELECT count(*)::int n FROM installation_evidence WHERE "orderId" = $1', [id])).toEqual([{ n: 0 }]);
    });

    it('otro instalador y el vendedor no pueden cerrar la orden; instalador sin evidencia no puede marcarla por etapa', async () => {
      const id = await approved('Ajena');
      const key = await upload(installer, 'EVIDENCE_PHOTO', id);
      await post(installer2, `/api/orders/${id}/evidence`, { photoKeys: [key] }).expect(404);
      await post(seller1, `/api/orders/${id}/evidence`, { photoKeys: [key] }).expect(401);
      await post(installer, `/api/orders/${id}/stage`, { status: 'INSTALLED' }).expect(409);
      expect(await status(id)).toBe('APPROVED');
    });

    it('la orden debe estar aprobada o en ruta', async () => {
      const id = await newOrder(seller1, 'Sin aprobar');
      await patch(admin, `/api/orders/${id}`, { installerId });
      const key = await upload(installer, 'EVIDENCE_PHOTO', id);
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [key] }).expect(409);
    });

    it('agenda: por fecha, sin fecha al final, con indicaciones y sin montos ni vendedor; no incluye lo cerrado ni lo ajeno', async () => {
      await q('DELETE FROM installation_evidence');
      await q(`UPDATE orders SET status = 'PAID'`);
      const late = await approved('Atrasada');
      const today = await approved('Hoy');
      const tomorrow = await approved('Mañana');
      const none = await approved('Sin fecha');
      const foreign = await approved('De otro', (await installer2.get('/api/auth/me')).body.user.id);
      const at = (ms: number) => new Date(Date.now() + ms).toISOString();
      await patch(admin, `/api/orders/${late}`, { scheduledAt: at(-3 * 86_400_000), installerNotes: 'Llevar escalera' });
      await patch(admin, `/api/orders/${today}`, { scheduledAt: at(60_000) });
      await patch(admin, `/api/orders/${tomorrow}`, { scheduledAt: at(26 * 3_600_000) });
      await put(seller1, `/api/orders/${late}/survey`, survey({ sellerNotes: 'Perro en el patio' })).expect(200);
      await q(`UPDATE orders SET "installerAssignedAt" = now() - interval '5 days'`); // asignaciones viejas: ninguna es "Nueva"
      const r = await installer.get('/api/installer/agenda').expect(200);
      expect(r.body.items.map((i: any) => i.client.businessName)).toEqual(['Atrasada', 'Hoy', 'Mañana', 'Sin fecha']);
      expect(r.body.items.map((i: any) => i.bucket)).toEqual(['LATE', expect.stringMatching(/TODAY|TOMORROW/), expect.stringMatching(/TOMORROW|LATER/), 'UNSCHEDULED']);
      expect(r.body.items[0]).toMatchObject({ installerNotes: 'Llevar escalera', sellerNotes: 'Perro en el patio' });
      expect(JSON.stringify(r.body)).not.toMatch(/quotedAmount|downPayment|seller"|sellerCommission|cost/i);
      expect(r.body.items.map((i: any) => i.id)).not.toContain(foreign);
      expect(none).toBeTruthy();
      await seller1.get('/api/installer/agenda').expect(401);
      await request(app.getHttpServer()).get('/api/installer/agenda').expect(401);
    });

    it('asignaciones nuevas: salen primero con isNew; al llegar o a las 48 h dejan de serlo', async () => {
      await q(`UPDATE orders SET status = 'PAID'`);
      const old = await approved('Vieja');
      const fresh = await approved('Reciente');
      await patch(admin, `/api/orders/${old}`, { scheduledAt: new Date(Date.now() - 86_400_000).toISOString() });
      await q(`UPDATE orders SET "installerAssignedAt" = now() - interval '3 days' WHERE id = $1`, [old]);
      const names = (r: any) => r.body.items.map((i: any) => `${i.client.businessName}:${i.isNew}`);

      // La reciente no tiene fecha y la vieja sí, pero la nueva va arriba
      expect(names(await installer.get('/api/installer/agenda').expect(200))).toEqual(['Reciente:true', 'Vieja:false']);
      expect(JSON.stringify((await installer.get('/api/installer/agenda')).body)).not.toMatch(/assignedAt/); // la fecha no sale al cliente

      // Al llegar deja de ser nueva
      await patch(admin, `/api/orders/${fresh}`, { arrivedAt: new Date().toISOString() }).expect(200);
      expect(names(await installer.get('/api/installer/agenda').expect(200))).toEqual(['Vieja:false', 'Reciente:false']);
      await patch(admin, `/api/orders/${fresh}`, { arrivedAt: null }).expect(200);
      expect(names(await installer.get('/api/installer/agenda').expect(200))).toEqual(['Reciente:true', 'Vieja:false']);

      // A las 48 h deja de serlo
      await q(`UPDATE orders SET "installerAssignedAt" = now() - interval '49 hours' WHERE id = $1`, [fresh]);
      expect(names(await installer.get('/api/installer/agenda').expect(200))).toEqual(['Vieja:false', 'Reciente:false']);
    });

    it('la fecha de asignación la fija solo el servidor: asignar, reasignar y quitar; las migradas no son nuevas', async () => {
      const id = await newOrder(seller1, 'Asignación');
      const stamp = async () => (await q('SELECT "installerAssignedAt" AS t FROM orders WHERE id = $1', [id]))[0].t as Date | null;
      expect(await stamp()).toBeNull();

      await patch(admin, `/api/orders/${id}`, { quotedAmount: 5000, installerId }).expect(200);
      const first = await stamp();
      expect(first).toBeInstanceOf(Date);
      expect(Date.now() - first!.getTime()).toBeLessThan(10_000);

      // Guardar sin cambiar de instalador no reinicia las 48 h
      await q(`UPDATE orders SET "installerAssignedAt" = now() - interval '30 hours' WHERE id = $1`, [id]);
      const before = await stamp();
      await patch(admin, `/api/orders/${id}`, { installerId, notes: 'Misma persona' }).expect(200);
      expect((await stamp())!.getTime()).toBe(before!.getTime());

      // Otro instalador: se reinicia y a él le sale como nueva
      const inst2 = (await installer2.get('/api/auth/me')).body.user.id;
      await post(admin, `/api/orders/${id}/stage`, { status: 'APPROVED' }).expect(201);
      await patch(admin, `/api/orders/${id}`, { installerId: inst2 }).expect(200);
      expect(Date.now() - (await stamp())!.getTime()).toBeLessThan(10_000);
      const agenda2 = (await installer2.get('/api/installer/agenda').expect(200)).body.items.find((i: any) => i.id === id);
      expect(agenda2).toMatchObject({ isNew: true });

      // Sin instalador se borra; ningún DTO acepta la fecha
      await patch(admin, `/api/orders/${id}`, { installerId: null }).expect(200);
      expect(await stamp()).toBeNull();
      await patch(admin, `/api/orders/${id}`, { installerAssignedAt: new Date().toISOString() }).expect(400);
    });

    it('una orden ya cerrada no se reabre: terminar otra vez → 409 y sale de la agenda', async () => {
      const id = await approved('Una sola vez');
      const key = await upload(installer, 'EVIDENCE_PHOTO', id);
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [key] }).expect(201);
      const key2 = await upload(installer, 'EVIDENCE_PHOTO', id);
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [key2] }).expect(409);
      expect((await installer.get('/api/installer/agenda').expect(200)).body.items.map((i: any) => i.id)).not.toContain(id);
    });

    it('historial del instalador: lo que ya terminó, sin montos', async () => {
      const id = await approved('Historial');
      const key = await upload(installer, 'EVIDENCE_PHOTO', id);
      await post(installer, `/api/orders/${id}/evidence`, { photoKeys: [key] }).expect(201);
      const r = await installer.get('/api/installer/history').expect(200);
      expect(r.body.items.map((i: any) => i.id)).toContain(id);
      expect(JSON.stringify(r.body)).not.toMatch(/quotedAmount|downPayment|cost/i);
      await installer2.get('/api/installer/history').expect(200).then((x) => expect(x.body.items.map((i: any) => i.id)).not.toContain(id));
    });
  });
});
