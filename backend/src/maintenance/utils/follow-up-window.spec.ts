import { isDueForFollowUp, monthsSince, parseSince } from './follow-up-window';

const d = (iso: string) => new Date(iso);

describe('meses desde la instalación (calendario, zona de México)', () => {
  it('cumple 5 meses el mismo día del mes: el día exacto cuenta', () => {
    const installed = d('2026-06-15T18:00:00Z');
    expect(isDueForFollowUp(installed, d('2026-11-14T18:00:00Z'))).toBe(false); // un día antes
    expect(isDueForFollowUp(installed, d('2026-11-15T18:00:00Z'))).toBe(true); // justo hoy
    expect(isDueForFollowUp(installed, d('2026-11-16T18:00:00Z'))).toBe(true);
  });

  it('fin de mes: 31-ago + 5 meses = 31-ene; un día 31 que no existe cae en el último del mes', () => {
    expect(monthsSince(d('2026-08-31T18:00:00Z'), d('2027-01-30T18:00:00Z'))).toBe(4);
    expect(monthsSince(d('2026-08-31T18:00:00Z'), d('2027-01-31T18:00:00Z'))).toBe(5);
    // 31-ene + 1 mes no existe en febrero: cae el 28 (2027 no es bisiesto)
    expect(monthsSince(d('2027-01-31T18:00:00Z'), d('2027-02-27T18:00:00Z'))).toBe(0);
    expect(monthsSince(d('2027-01-31T18:00:00Z'), d('2027-02-28T18:00:00Z'))).toBe(1);
  });

  it('año bisiesto: 29-feb-2028 + 12 meses cae el 28-feb-2029', () => {
    expect(monthsSince(d('2028-02-29T18:00:00Z'), d('2029-02-27T18:00:00Z'))).toBe(11);
    expect(monthsSince(d('2028-02-29T18:00:00Z'), d('2029-02-28T18:00:00Z'))).toBe(12);
  });

  it('cambio de año', () => {
    expect(monthsSince(d('2026-09-20T18:00:00Z'), d('2027-02-20T18:00:00Z'))).toBe(5);
    expect(isDueForFollowUp(d('2026-09-20T18:00:00Z'), d('2027-02-19T18:00:00Z'))).toBe(false);
  });

  it('usa el día de México, no el de UTC: 03:00Z del día 15 sigue siendo 14 en México', () => {
    const installed = d('2026-06-15T18:00:00Z');
    expect(isDueForFollowUp(installed, d('2026-11-15T03:00:00Z'))).toBe(false); // todavía es 14-nov en México
    expect(isDueForFollowUp(installed, d('2026-11-15T07:00:00Z'))).toBe(true);
  });

  it('una instalación futura o de hoy tiene 0 meses (nunca negativo)', () => {
    expect(monthsSince(d('2026-12-10T18:00:00Z'), d('2026-11-29T18:00:00Z'))).toBe(0);
    expect(monthsSince(d('2026-11-29T18:00:00Z'), d('2026-11-29T20:00:00Z'))).toBe(0);
  });

  it('meses largos: 8 y 13 meses', () => {
    expect(monthsSince(d('2026-03-10T18:00:00Z'), d('2026-11-29T18:00:00Z'))).toBe(8);
    expect(monthsSince(d('2025-10-01T18:00:00Z'), d('2026-11-29T18:00:00Z'))).toBe(13);
  });
});

describe('followUpSince', () => {
  it('fecha válida → inicio de ese día en México; inválida o vacía → null', () => {
    expect(parseSince('2026-06-01')!.toISOString()).toBe('2026-06-01T06:00:00.000Z');
    expect(parseSince('2026-02-31')).toBeNull();
    expect(parseSince('01/06/2026')).toBeNull();
    expect(parseSince(null)).toBeNull();
    expect(parseSince('')).toBeNull();
  });
});
