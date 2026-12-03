import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { MAILER } from '../src/mail/mailer';
import { ConsoleMailer } from '../src/mail/console.mailer';

export const CSRF = { 'X-Requested-With': 'adoors' };
export const SUPERADMIN = { email: 'superadmin@adoors.test', password: 'superadmin-test-123' };
export type Agent = ReturnType<typeof request.agent>;

/** Base limpia (el server corre las migraciones al arrancar). */
export const resetDatabase = async () => {
  const ds = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    username: 'adoors',
    password: 'adoors',
    database: 'adoors_test',
  });
  await ds.initialize();
  await ds.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await ds.destroy();
};

export const createApp = async (customize?: (b: TestingModuleBuilder) => TestingModuleBuilder) => {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (customize) builder = customize(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
  configureApp(app);
  await app.init();
  return app;
};

export const loginAs = async (app: NestExpressApplication, creds: { email: string; password: string }) => {
  const agent = request.agent(app.getHttpServer());
  await agent.post('/api/auth/login').set(CSRF).send(creds).expect(201);
  return agent;
};

/** Token que viene después del "#" en el link del último correo a `email`. */
export const tokenFromMail = (app: NestExpressApplication, email: string) => {
  const mail = app.get<ConsoleMailer>(MAILER).lastTo(email);
  expect(mail).toBeDefined();
  return /#([A-Za-z0-9_-]{20,})/.exec(mail.text)[1];
};

/** Un usuario de personal invitado por `inviter` que crea su contraseña con el link del correo. */
export const createStaff = async (
  app: NestExpressApplication,
  inviter: Agent,
  email: string,
  role: 'ADMIN' | 'SELLER' | 'INSTALLER' | 'DIRECTOR' | 'SUPERADMIN',
  password = 'pista-azul-1',
) => {
  await inviter.post('/api/users').set(CSRF).send({ fullName: `Usuario ${role}`, email, role }).expect(201);
  await request(app.getHttpServer())
    .post('/api/auth/reset')
    .set(CSRF)
    .send({ token: tokenFromMail(app, email), password })
    .expect(204);
  return loginAs(app, { email, password });
};

/**
 * Los prospectos de venta piden canal (`specs/reporte-semanal.md`). Las pruebas que no tratan del canal crean con
 * "Propio" para no repetirlo en cada alta; las que sí, lo mandan (o lo omiten) explícitamente.
 */
export const withChannel = (url: string, body: Record<string, unknown>) =>
  url === '/api/orders' && !('prospectChannel' in body) && body.serviceType !== 'MAINTENANCE' ? { prospectChannel: 'OWN', ...body } : body;
