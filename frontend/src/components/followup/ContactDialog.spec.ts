import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, ref } from 'vue';

const addContact = vi.fn();
vi.mock('@/api/orders', () => ({ default: { addContact: (id: string, p: unknown) => addContact(id, p) } }));

import ContactDialog from './ContactDialog.vue';

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
let app: ReturnType<typeof createApp> | null = null;
const open = ref(true);
const saved = vi.fn();

beforeEach(async () => {
  window.matchMedia = ((q: string) => ({ matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = '';
  open.value = true;
  saved.mockReset();
  addContact.mockReset().mockResolvedValue({ data: { id: 'o1', lastContactAt: '2026-12-03T18:00:00Z' } });
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(ContactDialog, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), orderId: 'o1', folio: 'ORD-1', onSaved: saved }) });
  app.mount(el);
  await tick();
});
afterEach(() => { app?.unmount(); app = null; });

const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) as HTMLButtonElement;

describe('Registré contacto', () => {
  it('por omisión es llamada y sin nota; manda solo medio y nota (la fecha la pone el servidor)', async () => {
    expect(button('Llamada').getAttribute('aria-pressed')).toBe('true');
    button('Guardar contacto').click();
    await tick();
    expect(addContact).toHaveBeenCalledWith('o1', { medium: 'CALL', note: undefined });
    expect(saved).toHaveBeenCalledWith(expect.objectContaining({ id: 'o1' }));
    expect(open.value).toBe(false);
  });

  it('elige el medio y recorta la nota', async () => {
    button('WhatsApp').click();
    const note = document.querySelector('textarea')!;
    note.value = '  Le marco el viernes  ';
    note.dispatchEvent(new Event('input'));
    await tick();
    button('Guardar contacto').click();
    await tick();
    expect(addContact).toHaveBeenCalledWith('o1', { medium: 'WHATSAPP', note: 'Le marco el viernes' });
  });

  it('si el servidor falla, avisa y no cierra', async () => {
    addContact.mockRejectedValueOnce({ response: { data: { message: 'Orden no encontrada' } } });
    button('Guardar contacto').click();
    await tick();
    expect(document.querySelector('[role=alert]')?.textContent).toContain('Orden no encontrada');
    expect(open.value).toBe(true);
  });
});
