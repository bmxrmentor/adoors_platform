/** Contraste WCAG 2.x entre dos colores (`#rrggbb` u `oklch(L C h)`). */

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** oklch → sRGB lineal (matrices de Björn Ottosson). */
const oklchToLinear = (l: number, c: number, hDeg: number): [number, number, number] => {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
};

const srgbChannel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toLinear = (c8: number) => srgbChannel(c8 / 255);

/** Convierte un color a sRGB lineal [r, g, b] en 0..1. */
export const toLinearRgb = (color: string): [number, number, number] => {
  const ok = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(color.trim());
  if (ok) return oklchToLinear(Number(ok[1]), Number(ok[2]), Number(ok[3])).map(clamp) as [number, number, number];
  const hex = color.replace('#', '');
  return [0, 2, 4].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16))) as [number, number, number];
};

export const luminance = (color: string): number => {
  const [r, g, b] = toLinearRgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrastRatio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** `#rrggbb` de un color (para mostrarlo en la documentación y en `<meta theme-color>`). */
export const toHex = (color: string): string => {
  const enc = (v: number) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(clamp(s) * 255).toString(16).padStart(2, '0');
  };
  const [r, g, b] = toLinearRgb(color);
  return `#${enc(r)}${enc(g)}${enc(b)}`;
};
