import { describe, expect, it } from 'vitest';
import { normalizePhone, parseVcard } from './contacts';

describe('normalizePhone', () => {
  it.each([
    ['+52 614 123 4567', '6141234567'],
    ['+52 1 614 123 4567', '6141234567'],
    ['5216141234567', '6141234567'],
    ['614-123-4567', '6141234567'],
    ['(614) 123 45 67', '6141234567'],
    ['6141234567', '6141234567'],
  ])('%s → %s', (raw, out) => expect(normalizePhone(raw)).toBe(out));

  it('conserva números de otra longitud y no truena con vacío', () => {
    expect(normalizePhone('+1 415 555 0100')).toBe('14155550100');
    expect(normalizePhone('')).toBe('');
    expect(normalizePhone('ext')).toBe('ext');
  });
});

describe('parseVcard', () => {
  const card = (body: string) => `BEGIN:VCARD\r\nVERSION:3.0\r\n${body}\r\nEND:VCARD\r\n`;

  it('lee nombre, empresa, correo y prefiere el celular', () => {
    const c = parseVcard(card('FN:Ana López\r\nORG:Bodegas del Norte;Ventas\r\nTEL;TYPE=WORK:+52 614 111 2222\r\nTEL;TYPE=CELL:+52 1 614 333 4444\r\nEMAIL:ana@mail.com'));
    expect(c).toMatchObject({ name: 'Ana López', company: 'Bodegas del Norte', phone: '6143334444', email: 'ana@mail.com', count: 1 });
  });

  it('sin FN arma el nombre con N (apellido;nombre)', () => {
    expect(parseVcard(card('N:Pérez;Luis;;;\r\nTEL:6141112233'))?.name).toBe('Luis Pérez');
  });

  it('con varios contactos toma el primero y dice cuántos había', () => {
    const c = parseVcard(card('FN:Primero\r\nTEL:6140000001') + card('FN:Segundo\r\nTEL:6140000002'));
    expect(c).toMatchObject({ name: 'Primero', phone: '6140000001', count: 2 });
  });

  it('une líneas plegadas y entiende prefijos de Apple (item1.TEL)', () => {
    const c = parseVcard(card('FN:Nombre muy\r\n  largo\r\nitem1.TEL;type=pref:+52 614 555 6677'));
    expect(c?.phone).toBe('6145556677');
    expect(c?.name).toContain('largo');
  });

  it('ignora lo que no es vcard o no trae datos', () => {
    expect(parseVcard('hola')).toBeNull();
    expect(parseVcard(card('NOTE:solo una nota'))).toBeNull();
  });
});
