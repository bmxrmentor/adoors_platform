import { colors, font, layout, motion, radius, zIndex } from './tokens';

const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/**
 * Escribe los tokens como variables CSS en <html>. global.css las traduce a clases de Tailwind
 * con @theme, así que los componentes nunca llevan un color suelto.
 */
export const applyCssVars = () => {
  const root = document.documentElement;
  Object.entries(colors).forEach(([k, v]) => root.style.setProperty(`--${kebab(k)}`, v));
  root.style.setProperty('--radius', `${radius.base}px`);
  root.style.setProperty('--font-display', font.display);
  root.style.setProperty('--font-sans', font.sans);
  root.style.setProperty('--font-numero', font.numero);
  root.style.setProperty('--t-fast', `${motion.fast}ms`);
  root.style.setProperty('--t-base', `${motion.base}ms`);
  root.style.setProperty('--t-slow', `${motion.slow}ms`);
  root.style.setProperty('--ease', motion.easing);
  root.style.setProperty('--control-h', `${layout.controlHeight}px`);
  root.style.setProperty('--max-content', `${layout.maxContent}px`);
  root.style.setProperty('--sidebar-w', `${layout.sidebarWidth}px`);
  Object.entries(zIndex).forEach(([k, v]) => root.style.setProperty(`--z-${k}`, String(v)));
};
