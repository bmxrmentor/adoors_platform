import { describe, expect, it } from 'vitest';
import { needsMeasurements, pieceToText, scheduleLabel, textToPiece } from './survey';

describe('piezas de accesorios', () => {
  it('ida y vuelta "2 × Control remoto"', () => {
    expect(pieceToText({ piece: ' Control remoto ', quantity: '2' })).toBe('2 × Control remoto');
    expect(textToPiece('2 × Control remoto')).toEqual({ quantity: '2', piece: 'Control remoto' });
  });
  it('cantidad inválida cuenta como 1; texto sin cantidad se conserva', () => {
    expect(pieceToText({ piece: 'Sensor', quantity: '0' })).toBe('1 × Sensor');
    expect(pieceToText({ piece: 'Sensor', quantity: '' })).toBe('1 × Sensor');
    expect(textToPiece('Sensor de fotocelda')).toEqual({ quantity: '1', piece: 'Sensor de fotocelda' });
  });
  it('los accesorios no llevan medidas', () => {
    expect(needsMeasurements('ACCESSORIES_SALE')).toBe(false);
    expect(needsMeasurements('EQUIPMENT_SALE')).toBe(true);
  });
});

describe('scheduleLabel', () => {
  const t = () => '10:00';
  const d = () => '2 dic';
  it('etiquetas de la agenda', () => {
    expect(scheduleLabel('TODAY', 'x', t, d)).toBe('Hoy · 10:00');
    expect(scheduleLabel('TOMORROW', 'x', t, d)).toBe('Mañana · 10:00');
    expect(scheduleLabel('LATE', 'x', t, d)).toBe('Atrasada · 2 dic');
    expect(scheduleLabel('LATER', 'x', t, d)).toBe('2 dic · 10:00');
    expect(scheduleLabel('UNSCHEDULED', null, t, d)).toBe('Sin fecha asignada');
  });
});
