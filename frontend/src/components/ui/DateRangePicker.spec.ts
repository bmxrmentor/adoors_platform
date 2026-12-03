import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import DateRangePicker from './DateRangePicker.vue';

const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const value = ref({ from: '2026-11-01', to: '2026-11-30' });
let app: ReturnType<typeof createApp> | null = null;

const mount = async () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(DateRangePicker, { modelValue: value.value, 'onUpdate:modelValue': (v: { from: string; to: string }) => (value.value = v), label: 'Periodo' }) });
  app.mount(el);
  await nextTick();
  return el;
};
const trigger = () => document.querySelector<HTMLButtonElement>('button[aria-label^="Periodo:"]')!;
const day = (n: number) =>
  [...document.querySelectorAll<HTMLElement>('[data-reka-calendar-cell-trigger]')].find((d) => d.textContent?.trim() === String(n) && !d.hasAttribute('data-outside-view'))!;
/** Un toque: presionar (enfoca el día) y soltar (clic) */
const tap = async (n: number) => {
  const d = day(n);
  d.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  d.click();
  await tick();
};
const open = async () => {
  trigger().click();
  await tick();
};

beforeEach(() => { document.body.innerHTML = ''; value.value = { from: '2026-11-01', to: '2026-11-30' }; });
afterEach(() => { app?.unmount(); app = null; });

describe('DateRangePicker', () => {
  it('muestra el rango como en Lovable: "1 nov 2026 – 30 nov 2026"', async () => {
    await mount();
    expect(trigger().textContent).toContain('1 nov 2026 – 30 nov 2026');
    expect(trigger().getAttribute('aria-label')).toBe('Periodo: 1 nov 2026 – 30 nov 2026');
  });

  it('abre un calendario en español que empieza en lunes', async () => {
    await mount();
    await open();
    expect(document.body.textContent).toMatch(/noviembre/i);
    const heads = [...document.querySelectorAll('th')].map((t) => t.textContent?.trim().toLowerCase());
    expect(heads[0]).toMatch(/^lun/);
  });

  it('al elegir el primer y el último día aplica el rango y se cierra', async () => {
    await mount();
    await open();
    await tap(10);
    expect(value.value).toEqual({ from: '2026-11-01', to: '2026-11-30' }); // con un solo día todavía no cambia
    await tap(20);
    expect(value.value).toEqual({ from: '2026-11-10', to: '2026-11-20' });
    expect(document.querySelector('[data-reka-calendar-cell-trigger]')).toBeNull(); // se cerró
    expect(trigger().textContent).toContain('10 nov 2026 – 20 nov 2026');
  });
});
