import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { assertSafeKey, mimeFromKey } from './file-storage';
import { LocalStorage } from './local.storage';

describe('claves de archivo', () => {
  it('acepta rutas normales', () => {
    expect(assertSafeKey('evidencias/o1/f.webp')).toBe('evidencias/o1/f.webp');
  });
  it.each(['', '/etc/passwd', '../x', 'a/../b', 'a//b', 'a/\u0000b'])('rechaza %j', (k) => {
    expect(() => assertSafeKey(k)).toThrow(/inválida/);
  });
  it('tipo por extensión', () => {
    expect(mimeFromKey('a/b.PDF')).toBe('application/pdf');
    expect(mimeFromKey('a/b.webp')).toBe('image/webp');
    expect(mimeFromKey('a/b.xyz')).toBe('application/octet-stream');
  });
});

describe('LocalStorage', () => {
  const root = mkdtempSync(join(tmpdir(), 'adoors-files-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const fs = new LocalStorage(root);

  it('put, head, readStart y remove', async () => {
    await fs.put({ key: 'evidencias/o1/f.pdf', body: Buffer.from('%PDF-1.7 hola'), mime: 'application/pdf' });
    expect((await fs.head('evidencias/o1/f.pdf'))?.sizeBytes).toBe(13);
    expect((await fs.readStart('evidencias/o1/f.pdf', 5)).toString()).toBe('%PDF-');
    await fs.remove('evidencias/o1/f.pdf');
    expect(await fs.head('evidencias/o1/f.pdf')).toBeNull();
  });
  it('no deja salir de la carpeta', async () => {
    await expect(fs.put({ key: '../fuera.txt', body: Buffer.from('x'), mime: 'text/plain' })).rejects.toThrow(/inválida/);
  });
});

describe('LocalStorage: URLs firmadas', () => {
  const root = mkdtempSync(join(tmpdir(), 'adoors-files-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const fs = new LocalStorage(root, 'secreto-de-prueba');
  const parse = (url: string) => Object.fromEntries(new URL(url, 'http://x').searchParams) as Record<string, string>;

  it('la subida solo vale para esa clave, tipo y tamaño, y vence', async () => {
    const up = await fs.createUpload({ key: 'abonos/o1/a.pdf', mime: 'application/pdf', maxBytes: 100 });
    expect(up.method).toBe('PUT');
    const q = parse(up.uploadUrl);
    expect(fs.verifyUpload('abonos/o1/a.pdf', q)).toEqual({ maxBytes: 100 });
    expect(fs.verifyUpload('abonos/o1/otra.pdf', q)).toBeNull();
    expect(fs.verifyUpload('abonos/o1/a.pdf', { ...q, max: '999999' })).toBeNull();
    expect(fs.verifyUpload('abonos/o1/a.pdf', { ...q, exp: String(Date.now() - 1) })).toBeNull();
  });
  it('la lectura firmada no sirve para otra clave ni con otro secreto', async () => {
    const q = parse(await fs.signedUrl({ key: 'documents/u/a.pdf', mime: 'application/pdf', ttlSeconds: 300 }));
    expect(fs.verifyRead('documents/u/a.pdf', q)).toBe(true);
    expect(fs.verifyRead('documents/u/b.pdf', q)).toBe(false);
    expect(new LocalStorage(root, 'otro').verifyRead('documents/u/a.pdf', q)).toBe(false);
    expect(fs.verifyRead('documents/u/a.pdf', { ...q, exp: String(Date.now() - 1) })).toBe(false);
  });
});

