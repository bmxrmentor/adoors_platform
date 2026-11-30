import { describe, expect, it } from 'vitest';
import { callLink, phoneMx, whatsappLink } from './phone';
import { formatMXN, formatRelative, initials } from './format';

describe('teléfonos de clientes', () => {
  it('normaliza formatos comunes a 10 dígitos', () => {
    expect(phoneMx('614 215 3702')).toBe('6142153702');
    expect(phoneMx('+52 614 128 37 01')).toBe('6141283701');
    expect(phoneMx('614-264-6917')).toBe('6142646917');
  });
  it('con dos números usa el último', () => {
    expect(phoneMx('614 405 49 32 / 614 133 73 70')).toBe('6141337370');
  });
  it('sin número válido no arma enlaces', () => {
    expect(phoneMx('123')).toBeNull();
    expect(phoneMx(null)).toBeNull();
    expect(phoneMx('')).toBeNull();
  });
  it('enlaces de llamada y WhatsApp', () => {
    expect(callLink('6142153702')).toBe('tel:+526142153702');
    expect(whatsappLink('6142153702')).toBe('https://wa.me/526142153702');
  });
});

describe('formato', () => {
  it('montos en MXN', () => {
    expect(formatMXN(12500.5).replace(/\s/g, ' ')).toMatch(/\$12,500\.50/);
    expect(formatMXN(null)).toMatch(/\$0\.00/);
  });
  it('fecha relativa reciente y absoluta si es vieja', () => {
    const now = new Date('2026-11-20T12:00:00Z');
    expect(formatRelative('2026-11-20T09:00:00Z', now)).toMatch(/3/);
    expect(formatRelative('2026-10-01T09:00:00Z', now)).toMatch(/2026/);
    expect(formatRelative(null, now)).toBe('—');
  });
  it('iniciales', () => {
    expect(initials('marcia gómez ruiz')).toBe('MG');
  });
});

import { formatDuration } from './format';
describe('formatDuration', () => {
  it('horas y minutos; "—" sin dato o dato imposible', () => {
    expect(formatDuration(2 * 3_600_000 + 5 * 60_000)).toBe('2 h 5 min');
    expect(formatDuration(45 * 60_000)).toBe('45 min');
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(0)).toBe('—');
    expect(formatDuration(-5)).toBe('—');
  });
});
