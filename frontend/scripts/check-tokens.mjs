// Falla si algún componente usa colores sueltos (specs/frontend-y-sistema-de-diseno.md, «Reglas de Tailwind»).
// Permitido: clases con nombre de la marca (bg-primary, text-terracotta…) y valores arbitrarios de layout.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../src', import.meta.url).pathname;
// design/tokens.ts es la ÚNICA fuente de tokens (theme.ts y global.css solo los exponen); los componentes de shadcn-vue generados (ui/) se revisan igual.
const SKIP_FILES = new Set(['tokens.ts', 'theme.ts', 'contrast.ts', 'global.css']);

const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const UTIL = 'bg|text|border|ring|outline|fill|stroke|from|via|to|shadow|decoration|divide|accent|caret|placeholder';
const RULES = [
  { re: new RegExp(`\\b(?:${UTIL})-(?:${PALETTE})-\\d{2,3}\\b`), msg: 'color de la paleta por defecto de Tailwind' },
  { re: new RegExp(`\\b(?:${UTIL})-\\[(?:#|oklch|rgb|hsl)`), msg: 'color arbitrario entre corchetes' },
  { re: /\b(?:bg|text|border)-(?:black|white)\b(?!\/)/, msg: 'negro/blanco puro (usa un token)' },
  { re: /style="[^"]*(?:color|background)\s*:\s*(?:#|rgb|hsl|oklch)/i, msg: 'color en línea' },
  { re: /:style="[^"]*(?:color|background)\s*:\s*['"]?(?:#|rgb|hsl|oklch)/i, msg: 'color en línea' },
];

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

let bad = 0;
for (const file of walk(ROOT)) {
  if (!/\.(vue|ts|css)$/.test(file) || file.endsWith('.spec.ts') || SKIP_FILES.has(file.split('/').pop())) continue;
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const { re, msg } of RULES) {
      if (re.test(line)) {
        bad++;
        console.error(`${file.replace(ROOT, 'src')}:${i + 1}  ${msg}\n    ${line.trim().slice(0, 140)}`);
      }
    }
  });
}
if (bad) {
  console.error(`\n${bad} uso(s) de color suelto. Usa los tokens de la marca (bg-primary, text-terracotta, bg-crema…).`);
  process.exit(1);
}
console.log('Tokens OK: sin colores sueltos.');
