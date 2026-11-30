/**
 * Única fuente de verdad del sistema de diseño de Adoors (Manual de Identidad).
 * De aquí salen las variables CSS (theme.ts las escribe en <html>) y las clases de Tailwind
 * (global.css las expone con @theme). Prohibido poner colores, tamaños o sombras sueltos en los componentes.
 * Los valores son los mismos oklch de la plataforma anterior. Ver specs/frontend-y-sistema-de-diseno.md.
 */

export interface ColorTokens {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  /** Azul Adoors #2D438F: acción principal y logo */
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
  ring: string;
  /** Marino #13287E */
  navy: string;
  /** Noche #0A1A5C: sidebar y encabezados oscuros */
  navyDeep: string;
  /** Rey #2F55E0: luz en degradados y foco */
  rey: string;
  /** Arena #C9A679: acento y datos clave */
  arena: string;
  /** Arena para texto sobre fondo claro */
  arenaInk: string;
  /** Hueso #F2EFE9 */
  hueso: string;
  steel: string;
  steelLight: string;
  whatsapp: string;
  serviceMaintenance: string;
  merik: string;
  stageComplete: string;
  profitPositive: string;
  /** Etapa "Cotización rechazada / Recuperar": índigo, distinto de las alertas rojas y los cierres verdes */
  rechazada: string;
  rechazadaSoft: string;
  rechazadaInk: string;
  /** Texto blanco sobre Noche (sidebar) */
  onNavy: string;
}

export const colors: ColorTokens = {
  background: 'oklch(0.974 0.006 84.6)',
  foreground: 'oklch(0.22 0.06 266)',
  card: 'oklch(1 0 0)',
  cardForeground: 'oklch(0.22 0.06 266)',
  popover: 'oklch(1 0 0)',
  popoverForeground: 'oklch(0.22 0.06 266)',
  primary: 'oklch(0.410 0.129 268.1)',
  primaryForeground: 'oklch(0.99 0.002 247)',
  secondary: 'oklch(0.953 0.009 84.6)',
  secondaryForeground: 'oklch(0.327 0.147 266.7)',
  muted: 'oklch(0.953 0.009 84.6)',
  mutedForeground: 'oklch(0.48 0.03 262)',
  accent: 'oklch(0.327 0.147 266.7)',
  accentForeground: 'oklch(0.98 0.005 250)',
  destructive: 'oklch(0.577 0.245 27.325)',
  destructiveForeground: 'oklch(0.984 0.003 247.858)',
  border: 'oklch(0.905 0.012 84)',
  input: 'oklch(0.89 0.014 84)',
  ring: 'oklch(0.514 0.215 266.6)',
  navy: 'oklch(0.327 0.147 266.7)',
  navyDeep: 'oklch(0.259 0.119 266.5)',
  rey: 'oklch(0.514 0.215 266.6)',
  arena: 'oklch(0.746 0.073 73.3)',
  arenaInk: 'oklch(0.546 0.072 73.5)',
  hueso: 'oklch(0.953 0.009 84.6)',
  steel: 'oklch(0.72 0.012 250)',
  steelLight: 'oklch(0.90 0.008 250)',
  whatsapp: '#25d366',
  serviceMaintenance: 'oklch(0.56 0.14 58)',
  merik: 'oklch(0.47 0.095 185)',
  stageComplete: 'oklch(0.70 0.17 162)',
  profitPositive: 'oklch(0.50 0.15 150)',
  rechazada: 'oklch(0.51 0.25 277)',
  rechazadaSoft: 'oklch(0.93 0.035 274)',
  rechazadaInk: 'oklch(0.45 0.23 277)',
  onNavy: 'oklch(0.99 0.002 247)',
};

/** Pares que deben cumplir contraste WCAG (tokens.spec.ts los revisa). */
export const contrastPairs: Array<{ fg: keyof ColorTokens; bg: keyof ColorTokens; min: number; use: string }> = [
  { fg: 'foreground', bg: 'background', min: 4.5, use: 'texto principal' },
  { fg: 'cardForeground', bg: 'card', min: 4.5, use: 'texto en tarjetas' },
  { fg: 'foreground', bg: 'muted', min: 4.5, use: 'texto sobre superficies suaves' },
  { fg: 'mutedForeground', bg: 'background', min: 4.5, use: 'texto secundario' },
  { fg: 'mutedForeground', bg: 'card', min: 4.5, use: 'texto secundario en tarjetas' },
  { fg: 'primaryForeground', bg: 'primary', min: 4.5, use: 'botón primario' },
  { fg: 'primary', bg: 'background', min: 4.5, use: 'links' },
  { fg: 'primary', bg: 'card', min: 4.5, use: 'links en tarjetas' },
  { fg: 'onNavy', bg: 'navyDeep', min: 4.5, use: 'texto del sidebar' },
  { fg: 'arena', bg: 'navyDeep', min: 3, use: 'acento arena sobre Noche' },
  { fg: 'arenaInk', bg: 'card', min: 3, use: 'texto arena sobre claro (rótulos grandes)' },
  { fg: 'destructiveForeground', bg: 'destructive', min: 4.5, use: 'botón de peligro' },
  { fg: 'destructive', bg: 'card', min: 4.5, use: 'errores' },
  { fg: 'rechazadaInk', bg: 'rechazadaSoft', min: 4.5, use: 'etapa rechazada' },
  { fg: 'foreground', bg: 'steel', min: 4.5, use: 'etapa neutra (nuevo contacto, aprobada)' },
  { fg: 'foreground', bg: 'whatsapp', min: 4.5, use: 'etapa en movimiento (cotización enviada, instalado)' },
  { fg: 'foreground', bg: 'stageComplete', min: 4.5, use: 'etapa de cierre (pagado)' },
  { fg: 'ring', bg: 'background', min: 3, use: 'anillo de foco' },
  { fg: 'ring', bg: 'card', min: 3, use: 'anillo de foco en tarjetas' },
  { fg: 'input', bg: 'card', min: 1.2, use: 'borde de campo (decorativo; el foco lo marca el anillo)' },
];

export const font = {
  display: "'Archivo Variable', 'Archivo', 'Barlow', system-ui, sans-serif",
  sans: "'Barlow', 'Archivo Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  numero: "'Barlow Condensed', 'Barlow', system-ui, sans-serif",
};

/** Radio base: sm = −4px, md = −2px, lg = base, xl = +4px, 2xl = +8px */
export const radius = { base: 12 } as const;

export const motion = { fast: 120, base: 200, slow: 320, easing: 'cubic-bezier(.2,.8,.2,1)' } as const;

export const layout = {
  /** Breakpoints: xs < 600 · sm 600–1023 · md 1024–1439 · lg ≥ 1440 */
  breakpoints: { sm: 600, md: 1024, lg: 1440 },
  gutter: { xs: 16, sm: 24, md: 32 },
  maxContent: 1200,
  controlHeight: 44,
  touchTarget: 44,
  sidebarWidth: 280,
} as const;

export const zIndex = { nav: 10, sheet: 40, modal: 50, toast: 60 } as const;
