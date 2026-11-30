import { beforeEach, describe, expect, it } from 'vitest';
import { MIN_GAP_MS, coordsLabel, mapsLink, resetTurn, waitTurn } from './geocode';

describe('waitTurn (1 petición por segundo)', () => {
  beforeEach(resetTurn);

  it('la primera pasa sin esperar y la siguiente espera el hueco', async () => {
    let clock = 10_000;
    const waits: number[] = [];
    const sleep = async (ms: number) => { waits.push(ms); clock += ms; };
    await waitTurn(() => clock, sleep);
    clock += 300;
    await waitTurn(() => clock, sleep);
    expect(waits).toEqual([MIN_GAP_MS - 300]);
  });

  it('si ya pasó más de un segundo no espera', async () => {
    let clock = 50_000;
    const waits: number[] = [];
    const sleep = async (ms: number) => { waits.push(ms); };
    await waitTurn(() => clock, sleep);
    clock += 2500;
    await waitTurn(() => clock, sleep);
    expect(waits).toEqual([]);
  });

  it('peticiones simultáneas quedan en fila, separadas por un segundo', async () => {
    const clock = 100_000;
    const waits: number[] = [];
    const sleep = async (ms: number) => { waits.push(ms); };
    await Promise.all([waitTurn(() => clock, sleep), waitTurn(() => clock, sleep), waitTurn(() => clock, sleep)]);
    expect(waits).toEqual([1000, 2000]);
  });
});

describe('texto de ubicación', () => {
  it('coordenadas a 6 decimales y enlace de Google Maps', () => {
    expect(coordsLabel(28.63530012, -106.0889)).toBe('28.635300, -106.088900');
    expect(mapsLink(28.6353, -106.0889)).toBe('https://maps.google.com/?q=28.6353,-106.0889');
  });
});
