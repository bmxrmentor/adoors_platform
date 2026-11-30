import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, h } from 'vue';
import ConfirmDialog from './ConfirmDialog.vue';
import { confirmar } from '@/composables/useConfirm';

const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
/** Espera a que el botón exista (el diálogo se pinta tras un tick) y lo pulsa. */
const click = async (label: RegExp) => {
  for (let i = 0; i < 40; i++) {
    const b = [...document.querySelectorAll<HTMLButtonElement>('[role=alertdialog] button')].find((x) => label.test(x.textContent ?? ''));
    if (b) return b.click();
    await tick(25);
  }
  throw new Error(`No apareció el botón ${label}`);
};
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  document.body.innerHTML = '';
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(ConfirmDialog) });
  app.mount(el);
});

afterEach(() => app.unmount());

describe('ConfirmDialog (confirmar)', () => {
  it('confirmar → resuelve true (el cierre del diálogo no debe ganarle al clic)', async () => {
    const p = confirmar({ title: '¿Seguro?', confirmText: 'Sí, hazlo' });
    await tick();
    await click(/Sí, hazlo/);
    await tick();
    await expect(p).resolves.toBe(true);
  });

  it('cancelar → resuelve false', async () => {
    const p = confirmar({ title: '¿Seguro?' });
    await tick();
    await click(/Cancelar/);
    await tick();
    await expect(p).resolves.toBe(false);
  });

  it('Escape → resuelve false', async () => {
    const p = confirmar({ title: '¿Seguro?' });
    await tick();
    document.querySelector('[role=alertdialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick(120);
    await expect(p).resolves.toBe(false);
  });
});
