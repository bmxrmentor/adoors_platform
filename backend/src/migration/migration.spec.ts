import { Collector } from './mappers';
import { applyHashes, parseExport, parseHashes } from './legacy';
import { mapUsers } from './mappers';
import { ROLES } from '../constants/roles';
import { buildExport, USERS } from '../../test/fixtures/supabase-export';

describe('claves de archivo', () => {
  const where = { table: 't', id: '1' };

  it('URL pública o firmada de Supabase → ruta dentro del bucket (con prefijo de destino)', () => {
    const c = new Collector();
    const base = 'https://x.supabase.co/storage/v1/object/public';
    expect(c.key(`${base}/documentos_cotizaciones/ORD-1/17.pdf`, 'documentos_cotizaciones', where)).toBe('order-quotes/ORD-1/17.pdf');
    expect(c.key(`${base}/catalogos_digitales/a%20b.pdf?t=1`, 'catalogos_digitales', where)).toBe('documents/a b.pdf');
    expect(c.key('evidencias/o1/f.webp', 'evidencias', where)).toBe('evidencias/o1/f.webp');
    expect(c.key('/evidencias/o1/f.webp', 'evidencias', where)).toBeNull(); // ruta del sitio
  });

  it('URL ajena o vacía no se migra; la ajena deja advertencia', () => {
    const c = new Collector();
    expect(c.key('https://otro.com/x.pdf', 'documentos_cotizaciones', where)).toBeNull();
    expect(c.key('  ', 'evidencias', where)).toBeNull();
    expect(c.key(null, 'evidencias', where)).toBeNull();
    expect(c.warnings).toHaveLength(1);
  });

  it('no repite archivos', () => {
    const c = new Collector();
    c.key('a.webp', 'evidencias', where);
    c.key('a.webp', 'evidencias', where);
    expect(c.files.size).toBe(1);
  });
});

describe('parseExport', () => {
  it('acepta el objeto envuelto en { export } y rechaza si falta una tabla', () => {
    expect(() => parseExport('{"export":{"auth_users":[]}}')).toThrow(/Faltan tablas/);
  });
});

describe('formato de Run SQL ("Copy JSON") y hashes', () => {
  const empty = Object.fromEntries(
    ['auth_users', 'perfiles', 'usuario_roles', 'clientes', 'ordenes', 'levantamientos', 'evidencias_instalacion',
      'abonos_reportados', 'catalogos', 'cotizaciones', 'historial_actividad'].map((t) => [t, [] as unknown[]]),
  );

  it('desenvuelve [ { export: {...} } ]', () => {
    expect(parseExport(JSON.stringify([{ export: empty }])).clientes).toEqual([]);
    expect(parseExport(JSON.stringify({ export: empty })).clientes).toEqual([]);
  });

  it('lee hashes (lista o [ { hashes: [...] } ]) y los pega por id', () => {
    const src = parseExport(JSON.stringify({ ...empty, auth_users: [{ id: 'u1', email: 'a@a.com' }, { id: 'u2', email: 'b@a.com' }] }));
    const list = parseHashes(JSON.stringify([{ hashes: [{ id: 'u1', encrypted_password: '$2a$10$x' }] }]));
    expect(applyHashes(src, list)).toBe(1);
    expect(src.auth_users[0]!.encrypted_password).toBe('$2a$10$x');
    expect(src.auth_users[1]!.encrypted_password).toBeUndefined();
  });

  it('un solo usuario no se confunde con un envoltorio', () => {
    expect(parseHashes('[{"id":"u1","encrypted_password":"$2a$10$x"}]')).toHaveLength(1);
  });

  it('rechaza hashes mal formados', () => {
    expect(() => parseHashes('[{"x":1}]')).toThrow(/hashes/);
  });
});

describe('roles forzados por correo (SUPERADMIN no existe en Lovable)', () => {
  it('el rol forzado gana sobre el de Lovable y el doble rol sale en el reporte', () => {
    const c = new Collector();
    const { rows, doubleRoles } = mapUsers(buildExport(), c, new Date('2026-11-23T00:00:00Z'), { 'director@adoors.mx': ROLES.SUPERADMIN });
    expect(rows.find((u) => u.id === USERS.director)!.role).toBe(ROLES.SUPERADMIN);
    expect(rows.find((u) => u.id === USERS.admin)!.role).toBe(ROLES.ADMIN);
    expect(doubleRoles.length).toBeGreaterThan(0);
  });

  it('un correo que no se migró deja advertencia', () => {
    const c = new Collector();
    mapUsers(buildExport(), c, new Date('2026-11-23T00:00:00Z'), { 'nadie@adoors.mx': ROLES.SUPERADMIN });
    expect(c.warnings.some((w) => /nadie@adoors.mx/.test(w.message))).toBe(true);
  });
});
