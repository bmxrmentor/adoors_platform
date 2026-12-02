import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import ResponsiveModal from './ResponsiveModal.vue';

const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const dialog = () => document.querySelector('[role=dialog]');

const open = ref(true);
let app: ReturnType<typeof createApp>;

/** Escritorio: matchMedia responde que sí cumple min-width (el modal centrado, no la hoja inferior). */
const desktop = () => {
  window.matchMedia = ((q: string) => ({
    matches: true, media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
};

beforeEach(async () => {
  desktop();
  document.body.innerHTML = '';
  open.value = true;
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({
    render: () =>
      h(ResponsiveModal, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Orden de prueba' }, { default: () => h('p', 'contenido') }),
  });
  app.mount(el);
  await tick();
});

afterEach(() => app.unmount());

describe('ResponsiveModal', () => {
  it('se abre con su título y contenido', () => {
    expect(dialog()).toBeTruthy();
    expect(document.body.textContent).toContain('Orden de prueba');
    expect(document.body.textContent).toContain('contenido');
  });

  it('un clic afuera (sobre el fondo) NO lo cierra', async () => {
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click']) document.body.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    const overlay = document.querySelector('[data-slot=dialog-overlay]');
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click']) overlay?.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    await tick();
    expect(open.value).toBe(true);
    expect(dialog()).toBeTruthy();
  });

  it('Esc sí lo cierra', async () => {
    dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    await tick();
    expect(open.value).toBe(false);
  });

  it('la X sí lo cierra', async () => {
    document.querySelector<HTMLButtonElement>('[data-slot=dialog-close]')!.click();
    await nextTick();
    await tick();
    expect(open.value).toBe(false);
  });
});
