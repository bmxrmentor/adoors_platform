import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';

const url = vi.fn(async (key: string) => ({ data: { url: `https://s3.test/${key}?sig=${url.mock.calls.length}`, expiresInSeconds: 300 } }));
vi.mock('@/api/files', () => ({ default: { url: (k: string) => url(k) } }));
vi.mock('@/composables/useFiles', () => ({ openFile: vi.fn() }));

import PhotoLightbox from './PhotoLightbox.vue';

const KEYS = ['evidencias/o1/a.jpg', 'evidencias/o1/b.jpg', 'evidencias/o1/c.jpg'];
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const key = (k: string) => new KeyboardEvent('keydown', { key: k, bubbles: true });
const img = () => document.querySelector<HTMLImageElement>('[role=dialog] img');
const counter = () => document.querySelector('[aria-live=polite]')?.textContent?.trim();

const open = ref(true);
const index = ref(1);
let app: ReturnType<typeof createApp>;

const mount = async (keys = KEYS) => {
  document.body.innerHTML = '';
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({
    render: () =>
      h(PhotoLightbox, {
        keys, label: 'Foto después', open: open.value, index: index.value,
        'onUpdate:open': (v: boolean) => (open.value = v), 'onUpdate:index': (v: number) => (index.value = v),
      }),
  });
  app.mount(el);
  await tick(80);
};

beforeEach(() => { url.mockClear(); open.value = true; index.value = 1; });
afterEach(() => app?.unmount());

describe('PhotoLightbox', () => {
  it('abre en la foto elegida, con contador, y precarga las vecinas', async () => {
    await mount();
    expect(counter()).toBe('2 / 3');
    expect(img()?.getAttribute('src')).toContain('evidencias/o1/b.jpg');
    expect(url.mock.calls.map((c) => c[0]).sort()).toEqual([...KEYS].sort());
  });

  it('las flechas del teclado cambian de foto y dan la vuelta en los extremos', async () => {
    await mount();
    document.dispatchEvent(key('ArrowRight')); await nextTick(); await tick();
    expect(counter()).toBe('3 / 3');
    document.dispatchEvent(key('ArrowRight')); await nextTick(); await tick();
    expect(counter()).toBe('1 / 3');
    document.dispatchEvent(key('ArrowLeft')); await nextTick(); await tick();
    expect(counter()).toBe('3 / 3');
    expect(img()?.getAttribute('src')).toContain('evidencias/o1/c.jpg');
  });

  it('los botones de pantalla también navegan', async () => {
    await mount();
    document.querySelector<HTMLButtonElement>('[aria-label="Foto siguiente"]')!.click();
    await nextTick(); await tick();
    expect(counter()).toBe('3 / 3');
    document.querySelector<HTMLButtonElement>('[aria-label="Foto anterior"]')!.click();
    await nextTick(); await tick();
    expect(counter()).toBe('2 / 3');
  });

  it('con una sola foto no hay flechas ni vuelta', async () => {
    index.value = 0;
    await mount([KEYS[0]]);
    expect(document.querySelector('[aria-label="Foto siguiente"]')).toBeNull();
    document.dispatchEvent(key('ArrowRight')); await nextTick();
    expect(counter()).toBe('1 / 1');
  });

  it('Esc la cierra', async () => {
    await mount();
    document.querySelector('[role=dialog]')!.dispatchEvent(key('Escape'));
    await nextTick(); await tick();
    expect(open.value).toBe(false);
  });

  it('si una foto no carga muestra el aviso y no se rompe', async () => {
    url.mockImplementationOnce(async () => { throw new Error('404'); });
    index.value = 0;
    await mount();
    expect(document.querySelector('[role=alert]')?.textContent).toContain('No se pudo cargar');
  });

  it('con el teclado cerrado no navega (no roba las flechas de la página)', async () => {
    await mount();
    open.value = false;
    await nextTick(); await tick();
    const before = index.value;
    document.dispatchEvent(key('ArrowRight')); await nextTick();
    expect(index.value).toBe(before);
  });
});
