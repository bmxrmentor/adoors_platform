/**
 * Auth, personal y roles contra PostgreSQL real (base `adoors_test`, ver .test.env).
 * Cada `agent` de supertest es "un navegador": guarda la cookie de sesión.
 *
 *   pnpm test:e2e
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { MAILER } from '../src/mail/mailer';
import { ConsoleMailer } from '../src/mail/console.mailer';
import { CSRF, SUPERADMIN, createApp, createStaff, loginAs, resetDatabase, tokenFromMail } from './helpers';

describe('Auth y personal (e2e)', () => {
  let app: NestExpressApplication;
  const server = () => app.getHttpServer();

  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
  });
  afterAll(async () => app.close());

  describe('sesión', () => {
    it('login pone la cookie httpOnly adoors_session y no manda el token en el body', async () => {
      const res = await request(server()).post('/api/auth/login').set(CSRF).send(SUPERADMIN).expect(201);
      const cookie = res.get('Set-Cookie').find((c) => c.startsWith('adoors_session='));
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/Path=\/api/);
      expect(res.body.user).toMatchObject({ email: SUPERADMIN.email, role: 'SUPERADMIN' });
      expect(JSON.stringify(res.body)).not.toMatch(/token|passwordHash/i);
    });

    it('sin cookie → 401; con cookie, GET /auth/me responde el usuario', async () => {
      await request(server()).get('/api/auth/me').expect(401);
      const director = await loginAs(app, SUPERADMIN);
      const me = await director.get('/api/auth/me').expect(200);
      expect(me.body.user.role).toBe('SUPERADMIN');
    });

    it('POST sin X-Requested-With → 403', async () => {
      await request(server()).post('/api/auth/login').send(SUPERADMIN).expect(403);
    });

    it('contraseña incorrecta → 401 con el mismo mensaje que un correo inexistente', async () => {
      const a = await request(server()).post('/api/auth/login').set(CSRF).send({ ...SUPERADMIN, password: 'mala-clave-1' }).expect(401);
      const b = await request(server()).post('/api/auth/login').set(CSRF).send({ email: 'nadie@adoors.test', password: 'mala-clave-1' }).expect(401);
      expect(a.body.message).toBe(b.body.message);
    });

    it('logout-all cierra la sesión en todos los dispositivos', async () => {
      const a = await loginAs(app, SUPERADMIN);
      const b = await loginAs(app, SUPERADMIN);
      await a.post('/api/auth/logout-all').set(CSRF).expect(204);
      await b.get('/api/auth/me').expect(401);
    });

    it('5 intentos fallidos bloquean la cuenta (423)', async () => {
      const email = 'bloqueo@adoors.test';
      const director = await loginAs(app, SUPERADMIN);
      await createStaff(app, director, email, 'SELLER');
      for (let i = 0; i < 4; i++) {
        await request(server()).post('/api/auth/login').set(CSRF).send({ email, password: 'mala-clave-1' }).expect(401);
      }
      await request(server()).post('/api/auth/login').set(CSRF).send({ email, password: 'mala-clave-1' }).expect(423);
      await request(server()).post('/api/auth/login').set(CSRF).send({ email, password: 'pista-azul-1' }).expect(423);
    });
  });

  describe('recuperar contraseña', () => {
    it('forgot siempre 204; el token sirve una sola vez y cierra las sesiones', async () => {
      const director = await loginAs(app, SUPERADMIN);
      const email = 'olvido@adoors.test';
      const seller = await createStaff(app, director, email, 'SELLER');
      await request(server()).post('/api/auth/forgot').set(CSRF).send({ email: 'no-existe@adoors.test' }).expect(204);
      await request(server()).post('/api/auth/forgot').set(CSRF).send({ email }).expect(204);
      const token = tokenFromMail(app, email);
      await request(server()).post('/api/auth/reset').set(CSRF).send({ token, password: 'nueva-clave-9' }).expect(204);
      await request(server()).post('/api/auth/reset').set(CSRF).send({ token, password: 'otra-clave-9' }).expect(400);
      await seller.get('/api/auth/me').expect(401);
      await loginAs(app, { email, password: 'nueva-clave-9' });
    });
  });

  describe('personal y roles', () => {
    it('el vendedor y el instalador no ven la lista de personal (401)', async () => {
      const director = await loginAs(app, SUPERADMIN);
      const seller = await createStaff(app, director, 'vende@adoors.test', 'SELLER');
      const installer = await createStaff(app, director, 'instala@adoors.test', 'INSTALLER');
      await seller.get('/api/users').expect(401);
      await installer.get('/api/users').expect(401);
      await director.get('/api/users').expect(200);
    });

    it('el admin da de alta vendedores pero no directores', async () => {
      const director = await loginAs(app, SUPERADMIN);
      const admin = await createStaff(app, director, 'admin@adoors.test', 'ADMIN');
      await admin.post('/api/users').set(CSRF).send({ fullName: 'Nuevo Vendedor', email: 'nuevo@adoors.test', role: 'SELLER' }).expect(201);
      const res = await admin.post('/api/users').set(CSRF).send({ fullName: 'Otro Director', email: 'dir2@adoors.test', role: 'DIRECTOR' }).expect(400);
      expect(res.body.message).toMatch(/Solo Dirección/);
    });

    it('el admin no puede editar ni desactivar a un director', async () => {
      const director = await loginAs(app, SUPERADMIN);
      const admin = await createStaff(app, director, 'admin2@adoors.test', 'ADMIN');
      await createStaff(app, director, 'dir-x@adoors.test', 'DIRECTOR');
      const list = await director.get('/api/users?role=DIRECTOR').expect(200);
      const id = list.body.items[0].id;
      await admin.patch(`/api/users/${id}`).set(CSRF).send({ status: 'DISABLED' }).expect(400);
    });

    it('nadie se desactiva a sí mismo ni se quita su acceso', async () => {
      const director = await loginAs(app, SUPERADMIN);
      const me = (await director.get('/api/auth/me')).body.user;
      await director.patch(`/api/users/${me.id}`).set(CSRF).send({ status: 'DISABLED' }).expect(400);
      await director.patch(`/api/users/${me.id}`).set(CSRF).send({ role: 'ADMIN' }).expect(400);
    });

    it('al desactivar a alguien su sesión deja de servir al momento', async () => {
      const director = await loginAs(app, SUPERADMIN);
      const seller = await createStaff(app, director, 'baja@adoors.test', 'SELLER');
      const list = await director.get('/api/users?search=baja@adoors.test').expect(200);
      await director.patch(`/api/users/${list.body.items[0].id}`).set(CSRF).send({ status: 'DISABLED' }).expect(200);
      await seller.get('/api/auth/me').expect(401);
    });
  });

  describe('alta con contraseña y contraseña nueva por Administración', () => {
    const login = (email: string, password: string) => request(server()).post('/api/auth/login').set(CSRF).send({ email, password });

    it('el admin da de alta a un instalador con contraseña: entra de inmediato, sin correo ni invitación pendiente', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const admin = await createStaff(app, root, 'jessica@adoors.test', 'ADMIN');
      const res = await admin.post('/api/users').set(CSRF)
        .send({ fullName: 'Edgar Instalador', email: 'edgar@adoors.test', phone: '+52 614 123 4567', role: 'INSTALLER', password: 'clave-nueva-7' })
        .expect(201);
      expect(res.body).toMatchObject({ email: 'edgar@adoors.test', role: 'INSTALLER', status: 'ACTIVE', phone: '+526141234567', invitePending: false });
      expect(JSON.stringify(res.body)).not.toMatch(/clave-nueva-7|passwordHash/);
      expect(app.get<ConsoleMailer>(MAILER).lastTo('edgar@adoors.test')).toBeUndefined(); // sin invitación
      const installer = await loginAs(app, { email: 'edgar@adoors.test', password: 'clave-nueva-7' });
      expect((await installer.get('/api/auth/me').expect(200)).body.user.role).toBe('INSTALLER');
    });

    it('sin contraseña sigue la invitación por correo, pendiente hasta que la cree', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const res = await root.post('/api/users').set(CSRF).send({ fullName: 'Por Invitar', email: 'invitar@adoors.test', role: 'SELLER' }).expect(201);
      expect(res.body.invitePending).toBe(true);
      expect(app.get<ConsoleMailer>(MAILER).lastTo('invitar@adoors.test')).toBeDefined();
      await login('invitar@adoors.test', 'cualquiera-1').expect(401);
    });

    it('una contraseña débil se rechaza (400) y no crea la cuenta', async () => {
      const root = await loginAs(app, SUPERADMIN);
      for (const password of ['corta1', 'sololetrasaquí', '123456789']) {
        const res = await root.post('/api/users').set(CSRF).send({ fullName: 'Débil', email: 'debil@adoors.test', role: 'SELLER', password }).expect(400);
        expect(res.body.message.join(' ')).toMatch(/contraseña/);
      }
      expect((await root.get('/api/users?search=debil@adoors.test')).body.total).toBe(0);
    });

    it('el admin no crea Directores ni con contraseña', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const admin = await createStaff(app, root, 'jessica2@adoors.test', 'ADMIN');
      const res = await admin.post('/api/users').set(CSRF).send({ fullName: 'Otro Director', email: 'dir-pw@adoors.test', role: 'DIRECTOR', password: 'clave-nueva-7' }).expect(400);
      expect(res.body.message).toMatch(/Solo Dirección/);
      await login('dir-pw@adoors.test', 'clave-nueva-7').expect(401);
    });

    it('Administración pone una contraseña nueva: la anterior deja de servir, la sesión abierta muere y se quita el bloqueo', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const seller = await createStaff(app, root, 'bloqueada@adoors.test', 'SELLER', 'clave-vieja-1');
      for (let i = 0; i < 5; i++) await login('bloqueada@adoors.test', 'mal-intento-9');
      await login('bloqueada@adoors.test', 'clave-vieja-1').expect(423); // bloqueada
      const id = (await root.get('/api/users?search=bloqueada@adoors.test')).body.items[0].id;

      await root.patch(`/api/users/${id}`).set(CSRF).send({ password: 'clave-fresca-2' }).expect(200);
      await seller.get('/api/auth/me').expect(401); // su sesión murió al momento
      await login('bloqueada@adoors.test', 'clave-vieja-1').expect(401);
      await login('bloqueada@adoors.test', 'clave-fresca-2').expect(201); // ya no está bloqueada
    });

    it('el admin no cambia la contraseña de un Director; una contraseña débil → 400', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const admin = await createStaff(app, root, 'jessica3@adoors.test', 'ADMIN');
      await createStaff(app, root, 'dir-pass@adoors.test', 'DIRECTOR', 'clave-dir-1');
      const dirId = (await root.get('/api/users?search=dir-pass@adoors.test')).body.items[0].id;
      await admin.patch(`/api/users/${dirId}`).set(CSRF).send({ password: 'clave-robada-3' }).expect(400);
      await login('dir-pass@adoors.test', 'clave-dir-1').expect(201); // la suya sigue igual
      await login('dir-pass@adoors.test', 'clave-robada-3').expect(401);
      await root.patch(`/api/users/${dirId}`).set(CSRF).send({ password: 'debil' }).expect(400);
    });

    it('el vendedor no puede dar de alta ni cambiar contraseñas (401)', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const seller = await createStaff(app, root, 'sin-poder@adoors.test', 'SELLER');
      await seller.post('/api/users').set(CSRF).send({ fullName: 'X', email: 'x@adoors.test', role: 'SELLER', password: 'clave-nueva-7' }).expect(401);
      const id = (await root.get('/api/users?search=sin-poder@adoors.test')).body.items[0].id;
      await seller.patch(`/api/users/${id}`).set(CSRF).send({ password: 'clave-nueva-7' }).expect(401);
    });
  });

  describe('cambiar mi contraseña', () => {
    const login = (email: string, password: string) => request(server()).post('/api/auth/login').set(CSRF).send({ email, password });
    const change = (a: ReturnType<typeof request.agent>, body: object) => a.post('/api/auth/change-password').set(CSRF).send(body);

    it('con la actual correcta: cambia, esta sesión sigue y las otras se cierran', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const phone = await createStaff(app, root, 'cambia@adoors.test', 'SELLER', 'clave-vieja-1');
      const laptop = await loginAs(app, { email: 'cambia@adoors.test', password: 'clave-vieja-1' });
      await change(phone, { currentPassword: 'clave-vieja-1', newPassword: 'clave-nueva-2' }).expect(204);
      await phone.get('/api/auth/me').expect(200); // recibió una cookie nueva
      await laptop.get('/api/auth/me').expect(401); // la otra sesión murió
      await login('cambia@adoors.test', 'clave-vieja-1').expect(401);
      await login('cambia@adoors.test', 'clave-nueva-2').expect(201);
    });

    it('actual incorrecta, nueva débil o igual a la actual → 400 (no 401: no saca de la sesión)', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const me = await createStaff(app, root, 'cambia2@adoors.test', 'INSTALLER', 'clave-vieja-1');
      const wrong = await change(me, { currentPassword: 'no-es-esta-9', newPassword: 'clave-nueva-2' }).expect(400);
      expect(wrong.body.message).toMatch(/actual no es correcta/);
      await change(me, { currentPassword: 'clave-vieja-1', newPassword: 'corta1' }).expect(400);
      const same = await change(me, { currentPassword: 'clave-vieja-1', newPassword: 'clave-vieja-1' }).expect(400);
      expect(same.body.message).toMatch(/distinta/);
      await me.get('/api/auth/me').expect(200); // sigue dentro
      await login('cambia2@adoors.test', 'clave-vieja-1').expect(201); // no cambió
    });

    it('sin sesión → 401; sin X-Requested-With → 403', async () => {
      await request(server()).post('/api/auth/change-password').set(CSRF).send({ currentPassword: 'x', newPassword: 'clave-nueva-2' }).expect(401);
      const root = await loginAs(app, SUPERADMIN);
      await root.post('/api/auth/change-password').send({ currentPassword: 'x', newPassword: 'clave-nueva-2' }).expect(403);
    });
  });

  describe('jerarquía de roles', () => {
    it('el director gestiona admins, vendedores y directores, pero nunca al superadmin', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const director = await createStaff(app, root, 'dir-jerarquia@adoors.test', 'DIRECTOR');
      await director.post('/api/users').set(CSRF).send({ fullName: 'Otro Admin', email: 'otro-admin@adoors.test', role: 'ADMIN' }).expect(201);
      const res = await director.post('/api/users').set(CSRF).send({ fullName: 'Otro Super', email: 'otro-super@adoors.test', role: 'SUPERADMIN' }).expect(400);
      expect(res.body.message).toMatch(/superadministrador/);
      const superId = (await root.get('/api/auth/me')).body.user.id;
      await director.patch(`/api/users/${superId}`).set(CSRF).send({ status: 'DISABLED' }).expect(400);
      await director.delete(`/api/users/${superId}`).set(CSRF).expect(400);
    });

    it('el superadmin sí crea y gestiona directores', async () => {
      const root = await loginAs(app, SUPERADMIN);
      await root.post('/api/users').set(CSRF).send({ fullName: 'Dir Nuevo', email: 'dir-nuevo@adoors.test', role: 'DIRECTOR' }).expect(201);
    });
  });

  describe('soft delete de usuarios', () => {
    it('eliminar no borra la fila: sale de la lista, no entra y se puede restaurar', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const seller = await createStaff(app, root, 'borrar@adoors.test', 'SELLER');
      const id = (await root.get('/api/users?search=borrar@adoors.test').expect(200)).body.items[0].id;

      await root.delete(`/api/users/${id}`).set(CSRF).expect(200);
      await seller.get('/api/auth/me').expect(401); // su sesión murió al momento
      await request(server()).post('/api/auth/login').set(CSRF).send({ email: 'borrar@adoors.test', password: 'pista-azul-1' }).expect(401);
      expect((await root.get('/api/users?search=borrar@adoors.test')).body.total).toBe(0);
      // Lo que manda la pantalla Personal: deleted=false debe listar activos (antes pedía los eliminados y salía vacía)
      expect((await root.get('/api/users?deleted=false&search=borrar@adoors.test').expect(200)).body.total).toBe(0);
      expect((await root.get('/api/users?deleted=false').expect(200)).body.total).toBeGreaterThan(0);
      const deleted = (await root.get('/api/users?deleted=true&search=borrar@adoors.test').expect(200)).body;
      expect(deleted.total).toBe(1);
      expect(deleted.items[0].deletedAt).toBeTruthy();

      // no se puede editar ni eliminar otra vez; el correo sigue reservado
      await root.patch(`/api/users/${id}`).set(CSRF).send({ status: 'ACTIVE' }).expect(409);
      await root.delete(`/api/users/${id}`).set(CSRF).expect(409);
      await root.post('/api/users').set(CSRF).send({ fullName: 'Repetido', email: 'borrar@adoors.test', role: 'SELLER' }).expect(409);

      // restaurar: vuelve a la lista, pero desactivado
      const restored = (await root.post(`/api/users/${id}/restore`).set(CSRF).expect(201)).body;
      expect(restored).toMatchObject({ status: 'DISABLED', deletedAt: null });
      await root.patch(`/api/users/${id}`).set(CSRF).send({ status: 'ACTIVE' }).expect(200);
    });

    it('nadie se elimina a sí mismo; un vendedor no elimina a nadie', async () => {
      const root = await loginAs(app, SUPERADMIN);
      const me = (await root.get('/api/auth/me')).body.user;
      await root.delete(`/api/users/${me.id}`).set(CSRF).expect(400);
      const seller = await createStaff(app, root, 'sin-permiso@adoors.test', 'SELLER');
      await seller.delete(`/api/users/${me.id}`).set(CSRF).expect(401);
    });
  });
});

describe('Health (e2e)', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    await resetDatabase();
    app = await createApp();
  });
  afterAll(async () => app.close());

  it('GET /api/health es público, responde 200 y no expone datos', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
  });
});
