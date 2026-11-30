import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { Order } from '@/api/orders';

const base = (over: Partial<Order>): Order => ({
  id: 'x', folio: 'ORD-1', status: 'NEW_CONTACT',
  client: { id: 'c', businessName: 'Cliente', phone: '6141112233', email: null, address: 'Av. Industrial 123' },
  requiredService: 'Puerta', serviceType: 'EQUIPMENT_SALE', scheduledAt: null, arrivedAt: null, isWarranty: false,
  stageChangedAt: null, createdAt: '2026-11-29T10:00:00Z', updatedAt: '2026-11-29T10:00:00Z',
  seller: { id: 's1', fullName: 'Marcia', phone: null }, installer: null, quotedAmount: 1000, downPayment: 0, balance: 1000,
  sellerCommission: null, commissionPaid: false, isMerik: false, notes: null, ...over,
});

const orders = [
  base({ id: 'a', folio: 'ORD-AAAA', status: 'NEW_CONTACT', client: { id: 'c1', businessName: 'Bodegas del Norte', phone: '6141112233', email: null, address: 'Av. Industrial 123' } }),
  base({ id: 'b', folio: 'ORD-BBBB', status: 'QUOTE_SENT', client: { id: 'c2', businessName: 'Farmacia San José', phone: null, email: null, address: null }, isMerik: true }),
  base({ id: 'c', folio: 'ORD-CCCC', status: 'REJECTED', rejectionReason: 'PRICE', client: { id: 'c3', businessName: 'Taller Ruiz', phone: null, email: null, address: null } }),
];

const stage = vi.fn();
vi.mock('@/api/orders', () => ({
  default: {
    board: vi.fn(async () => ({ data: { items: orders } })),
    stage: (...a: unknown[]) => stage(...a),
    get: vi.fn(), update: vi.fn(), create: vi.fn(), list: vi.fn(), history: vi.fn(),
  },
}));
vi.mock('@/api/users', () => ({ default: { list: vi.fn(async () => ({ data: { items: [] } })) } }));
vi.mock('@/api/clients', () => ({ default: { list: vi.fn(async () => ({ data: { items: [] } })) } }));

import Board from './Board.vue';
import { useSessionStore } from '@/stores/session';

const mountBoard = async (role: 'SELLER' | 'ADMIN') => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 's1', fullName: 'Marcia', email: 'm@x.test', role, phone: null };
  session.status = 'authenticated';
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Board, meta: { scope: role === 'SELLER' ? 'mine' : 'all' } }] });
  router.push('/');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  createApp({ render: () => h(Board) }).use(pinia).use(router).mount(el);
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 40));
  await nextTick();
  return el;
};

beforeEach(() => {
  document.body.innerHTML = '';
  stage.mockReset();
  window.matchMedia = window.matchMedia ?? ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) as unknown as MediaQueryList);
});

describe('Board (tablero de órdenes)', () => {
  it('pinta una columna por etapa con sus tarjetas, y los datos del cliente', async () => {
    const el = await mountBoard('ADMIN');
    const text = el.textContent ?? '';
    expect(text).toContain('Pipeline general');
    expect(text).toContain('Bodegas del Norte');
    expect(text).toContain('Farmacia San José');
    expect(text).toContain('MERIK');
    expect(el.querySelectorAll('section[aria-label]').length).toBeGreaterThanOrEqual(9);
  });

  it('el vendedor ve su título y solo se le ofrece mover dentro de sus etapas', async () => {
    const el = await mountBoard('SELLER');
    expect(el.textContent).toContain('Pipeline personal');
    // Tarjeta en "Nuevo contacto": ofrece Esperando cotización, Cotización enviada y Rechazada, pero no Aprobada
    const select = el.querySelector<HTMLSelectElement>('#move-a')!;
    const options = [...select.options].map((o) => o.textContent?.trim());
    expect(options).toContain('Esperando cotización');
    expect(options).toContain('Cotización enviada');
    expect(options).not.toContain('Aprobada');
    expect(options).not.toContain('Pagado');
  });

  it('la búsqueda filtra por nombre sin acentos', async () => {
    const el = await mountBoard('ADMIN');
    const input = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'farmacia san jose';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 40));
    expect(el.textContent).toContain('Farmacia San José');
    expect(el.textContent).not.toContain('Bodegas del Norte');
  });

  it('Administración mueve con el menú "Mover a…" y se llama a la API de etapa', async () => {
    stage.mockResolvedValue({ data: { ...orders[0], status: 'WAITING_QUOTE' } });
    const el = await mountBoard('ADMIN');
    const select = el.querySelector<HTMLSelectElement>('#move-a')!;
    select.value = 'WAITING_QUOTE';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 30));
    expect(stage).toHaveBeenCalledWith('a', { status: 'WAITING_QUOTE' });
  });
});
