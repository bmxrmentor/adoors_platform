import { describe, expect, it } from 'vitest';
import { colors, contrastPairs } from './tokens';
import { contrastRatio, toHex } from './contrast';

describe('tokens de color', () => {
  for (const pair of contrastPairs) {
    it(`${pair.use}: ${pair.fg} sobre ${pair.bg} ≥ ${pair.min}:1`, () => {
      const ratio = contrastRatio(colors[pair.fg], colors[pair.bg]);
      expect(ratio).toBeGreaterThanOrEqual(pair.min);
    });
  }

  it('los oklch de la marca coinciden con los hex del Manual de Identidad', () => {
    // Azul Adoors #2D438F, Noche #0A1A5C, Marino #13287E, Rey #2F55E0, Arena #C9A679, Hueso #F2EFE9
    const near = (a: string, b: string) => {
      const d = [1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
      return Math.max(...d) <= 3;
    };
    expect(near(toHex(colors.primary), '#2d438f')).toBe(true);
    expect(near(toHex(colors.navyDeep), '#0a1a5c')).toBe(true);
    expect(near(toHex(colors.navy), '#13287e')).toBe(true);
    expect(near(toHex(colors.rey), '#2f55e0')).toBe(true);
    expect(near(toHex(colors.arena), '#c9a679')).toBe(true);
    expect(near(toHex(colors.hueso), '#f2efe9')).toBe(true);
  });
});
