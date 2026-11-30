import { EXT_BY_KIND, buildKey, detectKind, keyBelongs, kindFromMime, purposeRule } from './file-rules';

const MB = 1024 * 1024;

describe('detectKind (firma de bytes)', () => {
  it('reconoce PDF, JPEG, PNG y WebP', () => {
    expect(detectKind(Buffer.from('%PDF-1.7\n'))).toBe('pdf');
    expect(detectKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe('jpeg');
    expect(detectKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe('png');
    expect(detectKind(Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 ')]))).toBe('webp');
  });
  it('un ejecutable con extensión .pdf no pasa', () => {
    expect(detectKind(Buffer.from('MZ\x90\x00\x03\x00\x00\x00'))).toBeNull();
    expect(detectKind(Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]))).toBeNull();
    expect(detectKind(Buffer.alloc(0))).toBeNull();
  });
  it('RIFF que no es WebP (un .wav) no pasa', () => {
    expect(detectKind(Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WAVEfmt ')]))).toBeNull();
  });
});

describe('reglas por propósito', () => {
  it('límites: comprobantes 15 MB, documentos 20 MB, catálogos 50 MB, cotizaciones 20 MB', () => {
    expect(purposeRule('PAYMENT_RECEIPT').maxBytes).toBe(15 * MB);
    expect(purposeRule('DOCUMENT', 'GUIDES').maxBytes).toBe(20 * MB);
    expect(purposeRule('DOCUMENT', 'CATALOGS').maxBytes).toBe(50 * MB);
    expect(purposeRule('CLIENT_QUOTE').maxBytes).toBe(20 * MB);
  });
  it('documentos y cotizaciones solo aceptan PDF; comprobantes también imágenes', () => {
    expect(purposeRule('DOCUMENT').kinds).toEqual(['pdf']);
    expect(purposeRule('CLIENT_QUOTE').kinds).toEqual(['pdf']);
    expect(purposeRule('PAYMENT_RECEIPT').kinds).toEqual(expect.arrayContaining(['jpeg', 'png', 'webp', 'pdf']));
  });
  it('la clave es <carpeta>/<dueño>/<uuid>.<ext>', () => {
    const key = buildKey('PAYMENT_RECEIPT', 'ord-1', 'webp');
    expect(key).toMatch(/^abonos\/ord-1\/[0-9a-f-]{36}\.webp$/);
    expect(keyBelongs(key, 'PAYMENT_RECEIPT', 'ord-1')).toBe(true);
    expect(keyBelongs(key, 'PAYMENT_RECEIPT', 'ord-2')).toBe(false);
    expect(keyBelongs(key, 'DOCUMENT', 'ord-1')).toBe(false);
    expect(keyBelongs('abonos/ord-1/sub/x.pdf', 'PAYMENT_RECEIPT', 'ord-1')).toBe(false);
  });
  it('tipo por mime; lo desconocido es null', () => {
    expect(kindFromMime('application/pdf')).toBe('pdf');
    expect(kindFromMime('image/jpeg')).toBe('jpeg');
    expect(kindFromMime('text/html')).toBeNull();
    expect(EXT_BY_KIND.jpeg).toBe('jpg');
  });
});
