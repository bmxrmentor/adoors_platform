import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';

const create = vi.fn();
vi.mock('@/api/orders', () => ({ default: { create: (p: unknown) => create(p) } }));
vi.mock('@/components/clients/ContactImport.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/clients/LocationPicker.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/clients/ClientSearch.vue', () => ({ default: { render: () => null } }));

import NewProspectModal from './NewProspectModal.vue';
import { useSessionStore } from '@/stores/session';

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
let app: ReturnType<typeof createApp> | null = null;
const open = ref(false);

beforeEach(async () => {
  window.matchMedia = ((q: string) => ({ matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = '';
  create.mockReset().mockResolvedValue({ data: { id: 'o1', folio: 'ORD-1' } });
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 's', fullName: 'Marcia', email: 'm@x.test', role: 'SELLER', phone: null };
  session.status = 'authenticated';
  const el = document.createElement('div');
  document.body.appendChild(el);
  open.value = false;
  app = createApp({ render: () => h(NewProspectModal, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }) });
  app.use(pinia).mount(el);
  open.value = true;
  await tick();
});
afterEach(() => { app?.unmount(); app = null; });

const type = async (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) => {
  el.value = value;
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input'));
  await tick(10);
};
const submit = async () => {
  (document.querySelector('#prospect-form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
  await tick();
};

describe('Nuevo prospecto: canal (Reporte Semanal)', () => {
  it('en una venta el canal es obligatorio y se manda el elegido', async () => {
    await type(document.querySelector('input')!, 'Bodegas del Norte');
    await submit();
    expect(create).not.toHaveBeenCalled();
    expect(document.querySelector('[role=alert]')?.textContent).toContain('cómo llegó el cliente');
    const anuncio = [...document.querySelectorAll('[role=radio]')].find((b) => b.textContent?.trim() === 'Anuncio') as HTMLButtonElement;
    anuncio.click();
    await tick(10);
    expect(anuncio.getAttribute('aria-checked')).toBe('true');
    await submit();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ prospectChannel: 'AD', client: expect.objectContaining({ businessName: 'Bodegas del Norte' }) }));
  });

  it('en un mantenimiento no se pide ni se manda', async () => {
    await type(document.querySelector('input')!, 'Farmacia');
    await type(document.querySelector('select')!, 'MAINTENANCE');
    expect(document.querySelector('[role=radiogroup]')).toBeNull();
    await type(document.querySelector('textarea')!, 'Ajuste de motor');
    await submit();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ serviceType: 'MAINTENANCE', prospectChannel: undefined }));
  });
});
