import { Controller, Get } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from './app.setup';

@Controller('ping')
class PingController {
  @Get() ping() { return { ok: true }; }
}

describe('CSP (configureApp)', () => {
  let app: NestExpressApplication;
  const directives = async () => {
    const res = await request(app.getHttpServer()).get('/api/ping').expect(200);
    return Object.fromEntries(String(res.headers['content-security-policy']).split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values];
    })) as Record<string, string[]>;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ controllers: [PingController] }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('el mapa solo abre Nominatim (connect) y los mosaicos de OpenStreetMap (img)', async () => {
    const d = await directives();
    expect(d['connect-src']).toEqual(["'self'", 'https://nominatim.openstreetmap.org']);
    expect(d['img-src']).toEqual(["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org']);
  });

  it('no abre comodines ni otros orígenes en scripts, estilos, marcos u objetos', async () => {
    const d = await directives();
    expect(d['script-src']).toEqual(["'self'"]);
    expect(d['style-src']).toEqual(["'self'"]);
    expect(d['frame-src']).toEqual(["'none'"]);
    expect(d['object-src']).toEqual(["'none'"]);
    for (const k of ['connect-src', 'img-src']) expect(d[k]).not.toContain('*');
  });
});
